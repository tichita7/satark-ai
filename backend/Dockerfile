# syntax=docker/dockerfile:1

FROM node:22-bookworm-slim AS deps-prod
WORKDIR /app
COPY package.json package-lock.json ./
COPY backend/package.json ./backend/
# Minimal workspace stub so npm ci resolves monorepo workspaces cleanly
COPY frontend/package.json ./frontend/
RUN npm ci --omit=dev --workspace=backend --include-workspace-root \
  && npm cache clean --force

FROM node:22-bookworm-slim AS builder
WORKDIR /app
COPY package.json package-lock.json ./
COPY backend/package.json ./backend/
COPY frontend/package.json ./frontend/
RUN npm ci --workspace=backend --include-workspace-root
COPY backend/tsconfig.json ./backend/
COPY backend/src ./backend/src
RUN npm run build --workspace=backend

FROM node:22-bookworm-slim AS runner
WORKDIR /app

ENV NODE_ENV=production \
    PORT=4000 \
    OCR_MAX_WORKERS=1

RUN groupadd --system --gid 1001 satark \
  && useradd --system --uid 1001 --gid satark --create-home satark

COPY --from=deps-prod --chown=satark:satark /app/node_modules ./node_modules
COPY --from=deps-prod --chown=satark:satark /app/package.json ./package.json
COPY --from=deps-prod --chown=satark:satark /app/backend/package.json ./backend/package.json
COPY --from=builder --chown=satark:satark /app/backend/dist ./backend/dist
# Preserve SQL migrations outside dist/ so resolveMigrationsDir() locates them
COPY --from=builder --chown=satark:satark /app/backend/src/db/migrations ./backend/src/db/migrations

USER satark
EXPOSE 4000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:' + (process.env.PORT || 4000) + '/api/health').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"]

CMD ["node", "backend/dist/server.js"]
