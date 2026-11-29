# Stage 1: Base with pnpm@9.1.0
FROM node:20-alpine AS base
ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
RUN corepack enable && corepack prepare pnpm@9.1.0 --activate
WORKDIR /app

# Stage 2: Install workspace dependencies & build shared + server
FROM base AS builder
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/shared/package.json ./packages/shared/
COPY server/package.json ./server/
COPY client/package.json ./client/
COPY server/prisma ./server/prisma
COPY server/prisma.config.ts ./server/prisma.config.ts

RUN pnpm install --frozen-lockfile --filter @algoforge/shared --filter algoforge-server

COPY packages/shared ./packages/shared
COPY server ./server

RUN pnpm --filter @algoforge/shared run build \
  && pnpm --filter algoforge-server exec prisma generate \
  && pnpm --filter algoforge-server run build

# Stage 3: Production runner
FROM base AS runner
WORKDIR /app
ENV NODE_ENV=production

COPY --from=builder /app/package.json /app/pnpm-workspace.yaml /app/pnpm-lock.yaml ./
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/packages/shared/package.json ./packages/shared/package.json
COPY --from=builder /app/packages/shared/dist ./packages/shared/dist
COPY --from=builder /app/server/package.json ./server/package.json
COPY --from=builder /app/server/node_modules ./server/node_modules
COPY --from=builder /app/server/dist ./server/dist
COPY --from=builder /app/server/prisma ./server/prisma
COPY --from=builder /app/server/prisma.config.ts ./server/prisma.config.ts

WORKDIR /app/server
EXPOSE 3001
CMD ["sh", "-c", "pnpm exec prisma migrate deploy && node dist/server.js"]
