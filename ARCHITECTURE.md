# AlgoForge Architecture

AlgoForge is a modular full-stack DSA preparation platform backed by Express 5, PostgreSQL 16, Redis 7, and BullMQ. This document captures the implemented architecture, data model, security boundaries, and explicit engineering trade-offs.

---

## 1. High-Level System Overview

```mermaid
flowchart TD
    Client["React 19 SPA (TanStack Query + Virtualized Lists)"]
    API["Express 5 REST API (/api/v1) + Auth / CSRF / Idempotency / Zod"]
    SSE["Unified SSE Stream (/api/v1/events/stream)"]
    Queues["BullMQ (sync-queue, jobs-queue)"]
    Worker["Background Worker (server/src/worker.ts or inline)"]
    Http["ExternalHttpClient (AbortController + Bounded Backoff)"]
    DB[("PostgreSQL 16 (Prisma + pg.Pool + Partial Indexes)")]
    Redis[("Redis 7 (Tag Cache + Pub/Sub + BullMQ)")]
    Ext["LeetCode / Codeforces / AtCoder / GitHub / Gemini"]

    Client <-->|"HTTPS JSON + Cookies + CSRF"| API
    Client <--|"SSE (Last-Event-ID)"| SSE
    API <-->|"Prisma + Raw SQL"| DB
    API <-->|"JSON Cache + Idempotency"| Redis
    API -->|"Deterministic jobId"| Queues
    Queues -->|"Consume"| Worker
    Worker <-->|"Transactions"| DB
    Worker -->|"Publish Events"| Redis
    Redis -->|"Pub/Sub"| SSE
    Worker --> Http
    API --> Http
    Http <-->|"HTTPS"| Ext
```

---

## 2. Monorepo & Layered Backend

| Layer | Responsibility | Implementation |
|---|---|---|
| **`packages/shared`** | Single source of truth for Zod v4 validation schemas, enums, and TypeScript contracts. | `packages/shared/src/index.ts` |
| **`server/src/routes`** | Versioned `/api/v1` routes, rate limiters, auth guards, idempotency, and Zod validation. | Express 5 Router |
| **`server/src/middleware`** | `requestId`, Pino logging, Helmet/CORS/CSRF, sanitization, auth projection, idempotency, error mapping. | Express middleware |
| **`server/src/controllers`** | Thin HTTP adapters enforcing `{ success: true, data }` / `{ success: false, error }`. | Express controllers |
| **`server/src/services`** | Domain logic (SM-2 scheduling, analytics orchestration, sheet cloning, sync, AI helpers). | TypeScript services |
| **`server/src/repositories`** | Data access using Prisma `.select` projections, `$transaction`, and SQL-native aggregations. | Prisma + `pg.Pool` |
| **`server/src/workers`** | 2 BullMQ queues (`sync-queue`, `jobs-queue`), standalone `worker.ts` entrypoint, and scheduled jobs. | BullMQ + Redis |

---

## 3. Request Lifecycle, Security & Concurrency Control

### Middleware Pipeline (`server/src/app.ts`)
1. `requestId` & `requestLogger` (Pino, redacting `cookie`, `authorization`, `password`, and tokens).
2. `helmet` CSP + multi-origin CORS allowlist with credentials.
3. `compression` (SSE-exempt so `text/event-stream` chunks flush immediately).
4. `express.json({ limit: '1mb' })`, `cookieParser`, and recursive input `sanitize` (`$` keys, `__proto__`, null bytes).
5. `doubleCsrfProtection` bound to `req.cookies['token']` with a dedicated `CSRF_SECRET` (exempting secret-authenticated `/api/v1/internal/cron`).
6. Redis-backed rate limiters (`HybridRedisStore` with per-limiter `MemoryStore` fallback).
7. Route-level `protect` / `optionalAuth`, `validate` (Zod v4; stores parsed query on `res.locals.validated` for Express 5 compatibility), and `idempotency`.
8. Centralized `errorHandler` + Sentry error hook mapping `ZodError` (`400`), `SyntaxError` (`400`), Prisma `P2002` (`409`), `P2003`/`P2023` (`400`), `P2025` (`404`), and `AppError`.

### Auth, Idempotency & Optimistic Concurrency
- **Refresh Token Family Rotation (`token.repository.ts`)**: `rotateToken` executes `updateMany({ where: { token, isRevoked: false }, data: { isRevoked: true } })` + new token insert inside `prisma.$transaction`. Concurrent reuse of a rotated token yields `count === 0` and triggers whole-family revocation.
- **Idempotency-Key Middleware (`middleware/idempotency.ts`)**: Optional `Idempotency-Key` header on `POST /integrations/sync`, `POST /sheets/:id/clone`, and `POST /export`:
  - Reserves an `IN_FLIGHT` lock (`SET ... NX EX 60` in Redis, with in-memory fallback when Redis is absent).
  - Replays `{ statusCode, body }` with `Idempotency-Replayed: true` on identical retries.
  - Rejects payload mismatches with `422` and concurrent in-flight duplicates with `409`.
- **Optimistic Concurrency Control (`question.service.ts`)**: `PATCH`/`PUT /questions/:questionId` supports optional `expectedUpdatedAt`. When provided, `questionRepository.updateIfUnmodified` executes a conditional `updateMany({ where: { id, deletedAt: null, updatedAt } })` inside `$transaction` and returns `409 Conflict` if the row changed concurrently.
- **IDOR Prevention**: `reorderQuestions` verifies ownership of every ID (`countOwnedActiveQuestions`) and scopes the batch SQL `UPDATE` by `userId` and active `deletedAt IS NULL` parent rows.

---

## 4. Database Design & SQL Patterns (`server/prisma/schema.prisma`)

- **Connection Pool (`config/database.ts`)**: `pg.Pool` defaults to `DB_POOL_MAX=10` (configurable via env) and `statement_timeout: 10000` so free-tier PostgreSQL deployments do not exhaust connection limits.
- **Denormalized `Question.userId` & Partial Indexes**: Eliminates multi-hop `Topic`/`SubTopic` joins on review queues and analytics; migration `20261129133000_overhaul_baseline_and_features` adds `WHERE "deletedAt" IS NULL` partial composite indexes.
- **SQL-Native Analytics (`analytics.repository.ts`)**: `DATE_TRUNC('day', ...)`, ISO-week (`IYYY-Www`) velocity, pattern diagnostics, and `ORDER BY RANDOM()` run directly in PostgreSQL instead of loading attempt histories into Node heap.
- **Atomic Batch Reordering**: Drag/arrow reorders execute a single parameterized `UPDATE "Question" SET "order" = CASE id ... END` inside a transaction instead of N sequential updates.

---

## 5. Caching, Async Jobs & Real-Time Transport

### Redis Cache (`server/src/utils/cache.ts`)
- **Plain JSON Serialization**: Stores UTF-8 JSON with explicit TTLs (`redis.get`/`set`) for low CPU overhead and human-debuggable keys.
- **Tag-Based Invalidation**: `setWithTag` registers keys under `tag:${tag}` and preserves the longest active member TTL (`pttl` check) so short-lived 300s analytics caches never shorten 24h `user:${id}:ai` tags.
- **In-Process Single-Flight Coalescing**: `getOrSet` deduplicates concurrent identical cache misses via an in-memory `inflightRequests` `Map` so thundering-herd misses trigger only one upstream/DB loader call per Node process.

### 2-Queue BullMQ Pipeline & SSE (`server/src/workers/`)
- **`sync-queue`**: Runs `platformSync` (LeetCode GraphQL, Codeforces API, AtCoder API, GitHub contribution calendar) using `ExternalHttpClient` (`AbortController` timeouts + bounded jittered backoff + `Retry-After`).
- **`jobs-queue`**: Runs `sheetClone` (batched `createMany` + post-commit `cloneCount`), `dataExport` (DB-backed `DataExport`), and scheduled maintenance (`trashPurge`, `tokenCleanup`, `contestRefresh`, `syncScheduler`, `contestReminder`).
- **Job Ledger (`BackgroundJob`) & Unified SSE (`/api/v1/events/stream`)**: Enqueued jobs record deterministic `jobId`s (`sync:${userId}:${platform}`, `clone:${userId}:${sheetId}`), persist progress/failures in PostgreSQL (retriable via `POST /jobs/:id/retry`), and publish typed frames (`sync:progress`, `sync:complete`, `clone:complete`, `export:ready`, `notification:new`, `job:update`) over Redis Pub/Sub with a 5-minute replay buffer (`Last-Event-ID`).

---

## 6. Key Engineering Trade-Offs

- **SSE over WebSockets**: Job progress and notifications are unidirectional server-to-client streams; SSE reuses standard HTTP/cookie auth, auto-reconnects via `EventSource`, and replays missed events with `Last-Event-ID` without maintaining bidirectional socket state.
- **2 BullMQ Queues without a separate DLQ**: Failed jobs are already persisted with error diagnostics in PostgreSQL `BackgroundJob` and exposed to the user via `/api/v1/jobs/:id/retry`, removing dead-letter queue duplication.
- **Inline Worker Toggle (`ENABLE_INLINE_WORKER`)**: Supports running BullMQ workers in a standalone `worker.ts` process in multi-container Docker setups or inline inside the Express process on single-instance free-tier hosting.
- **Mocked Unit Tests + Real-Infra Integration Suite**: Fast unit suites (`vitest.config.ts`) mock Prisma/Redis for rapid feedback, while `server/integration/backend.integration.test.ts` (`vitest.integration.config.ts`) verifies transactions, locking, SQL ordering, and Redis single-flight against real PostgreSQL 16 and Redis 7 containers in CI.

---

## 7. Testing & Verification

- **Server Unit Tests (`pnpm --filter algoforge-server run test`)**: Vitest + Supertest covering auth/CSRF, idempotency, optimistic concurrency, cache coalescing, SM-2 math, routes, and workers.
- **Server Integration Tests (`pnpm --filter algoforge-server run test:integration`)**: Real PostgreSQL + Redis checks for concurrent token-rotation race conditions, atomic SQL reordering, IDOR rejection, optimistic `409` conflicts, and Redis single-flight behavior.
- **Local Benchmark (`pnpm --filter algoforge-server run benchmark`)**: Seeds 2,000 questions + 10,000 attempts, prints `EXPLAIN (ANALYZE, BUFFERS)` query plans, and measures cold PostgreSQL vs. Redis cache-hit latencies locally.
- **Client & E2E**: Vitest + React Testing Library unit specs and Playwright browser specs (`e2e/`).
