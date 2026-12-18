# Satark AI

**Think before you trust.**

Satark AI is an India-first, multilingual, evidence-backed digital scam analysis and fraud awareness platform designed for everyday consumers, including parents and senior citizens.

> **Advisory Notice:** Satark AI is an independent consumer fraud awareness tool. AI assessments highlight common fraud patterns and cannot guarantee that any message, call, screenshot, or URL is safe. For cybercrime emergencies in India, call **1930** or visit **cybercrime.gov.in**.

---

## Project Status

### Implemented
- **Monorepo workspace** (`npm` workspaces) with `frontend/`, `backend/`, `docs/`, and `.github/workflows/`.
- **Frontend UI (`Next.js` App Router, React, TypeScript, Tailwind CSS):**
  - Stitch-faithful responsive light/dark UI with English and Hindi localization, accessibility preferences, and custom SVG brand mark.
  - Pages implemented: `/` (Landing), `/analyze` (Analysis Workspace), `/analyze/results` (Illustrative Results & Read-Aloud), `/awareness` & `/awareness/[slug]` (Scam Awareness Centre), `/history` (Opt-in Local History), `/settings`, and `/login` (Guest-first entry).
  - Note: Frontend analysis views currently display clearly labeled illustrative preview results until Phase 3B live RAG/LLM integration is connected.
- **Backend & Database Foundation (`Node.js`, `Express.js`, `TypeScript`, `PostgreSQL` + `pgvector`):**
  - Validated environment config (`backend/src/config/env.ts`), structured JSON logging with sensitive-data redaction, `X-Request-Id` propagation, restricted CORS, bounded in-memory IP rate limiting, Zod validation, and centralized error handling.
  - PostgreSQL connection pooling with strict TLS certificate verification (`sslmode=verify-full` / `DB_SSL=true`), version-controlled SQL migrations (`backend/src/db/migrator.ts`), advisory/user/metadata repositories, and `GET /api/health` + `GET /api/ready` probes.

### Planned for Future Phases (Not Yet Implemented)
- Official cybersecurity advisory corpus ingestion and embeddings pipeline.
- Hybrid retrieval (semantic `pgvector` + PostgreSQL full-text search) and structured LLM risk assessment orchestration.
- OCR screenshot text extraction and optional authenticated accounts.

---

## Architecture & Database Overview

```text
Satark AI/
├── design-reference/      # Read-only Google Stitch HTML & screenshot references
├── frontend/              # Next.js App Router + React + TypeScript + Tailwind CSS
├── backend/               # Express.js + TypeScript API server & DB layer
│   ├── src/
│   │   ├── ai/            # Embedding & LLM provider interfaces (stubs in Phase 3A)
│   │   ├── config/        # Zod-validated environment configuration
│   │   ├── controllers/   # HTTP request handlers
│   │   ├── db/            # Pool, SSL normalization, pgvector helper, SQL migrations
│   │   ├── middleware/    # CORS, request context, rate limiter, Zod validator, errors
│   │   ├── repositories/  # Parameterized SQL repositories
│   │   ├── retrieval/     # Hybrid retrieval interface (stub in Phase 3A)
│   │   ├── routes/        # Express API routers
│   │   ├── schemas/       # Shared Zod validation schemas
│   │   ├── services/      # Business & readiness services
│   │   └── utils/         # Structured logger & API response envelopes
│   └── tests/             # Node test runner unit & DB integration suites
├── docs/                  # Architecture & design-reference documentation
├── .github/workflows/     # GitHub Actions CI workflow
├── .env.example           # Root environment template
└── package.json           # Root npm workspaces configuration ("satark-ai")
```

### Database Schema (`001_initial_schema.sql`)
- **`advisory_sources`**: Official issuing bodies (government, regulators, law enforcement, CERT) with citation URLs and country codes.
- **`advisory_documents`**: Official advisories linked to sources with SHA-256 content deduplication (`uq_advisory_documents_content_sha256`, `uq_advisory_documents_source_url_lang`).
- **`advisory_chunks`**: Chunked advisory text paired with configurable `vector(768)` embeddings (`HNSW` cosine index `idx_advisory_chunks_embedding_hnsw`), dimension check constraint, and generated `tsvector` full-text column (`GIN` index `idx_advisory_chunks_search_tsv`).
- **`analysis_metadata`**: Privacy-first aggregate request/outcome metadata (`request_id`, `input_mode`, languages, `risk_level`, `scam_category`, `advisory_match_count`, `latency_ms`, `is_guest`). **Raw user messages, screenshots, submitted URLs, OTPs, and PII are never stored by default.**
- **`users` & `user_preferences`**: Schema prepared for optional authenticated preferences; guest analysis never writes user records.

### Migrations
- Versioned SQL files live in [`backend/src/db/migrations/`](backend/src/db/migrations/) (`001_*.sql`, `002_*.sql`, ...).
- `backend/src/db/migrator.ts` acquires a transaction-level PostgreSQL advisory lock (`pg_advisory_xact_lock`), records applied versions and SHA-256 checksums in `schema_migrations`, aligns `vector(768)` with `EMBEDDING_DIMENSIONS`, and aborts on checksum tampering.
- Never edit an already-applied migration file; add a new sequentially numbered `.sql` file instead.

---

## Local Setup & Verification

### Prerequisites
- **Node.js:** v20+ (verified on v24.15.0)
- **npm:** v10+ (verified on v11.12.1)
- **PostgreSQL 16+ with `pgvector`** (local or managed Neon development branch)

### 1. Install Dependencies

Run from the repository root (`Satark AI/`):

```bash
npm install
```

### 2. Configure Environment Variables

Create local env files (ignored by Git; see `.env.example` and `backend/.env.example`):

- **`backend/.env`** (optional defaults exist for `npm run dev:backend` and `GET /api/health`, while `DATABASE_URL` is required for migrations and `GET /api/ready`):
  ```env
  NODE_ENV=development
  PORT=4000
  CORS_ORIGIN=http://localhost:3000
  DATABASE_URL=postgresql://USER:YOUR_PASSWORD@HOST/satark_ai?sslmode=verify-full
  DB_SSL=false
  EMBEDDING_DIMENSIONS=768
  ```
- **`frontend/.env.local`**:
  ```env
  NEXT_PUBLIC_API_BASE_URL=http://localhost:4000
  ```

> **PostgreSQL SSL note:** Use explicit `sslmode=verify-full` for TLS-enabled managed databases such as Neon (or set `DB_SSL=true`). In `backend/src/db/pool.ts`, legacy aliases (`sslmode=prefer`, `require`, `verify-ca` without `uselibpqcompat=true`) are also normalized to `sslmode=verify-full` with `rejectUnauthorized: true` so strict certificate verification is preserved without `pg` deprecation warnings.

### 3. Run Database Migrations

```bash
npm run db:migrate --workspace=backend
```

### 4. Start Development Servers

Backend API server (default `http://localhost:4000`):

```bash
npm run dev:backend
```

Frontend Next.js server (default `http://localhost:3000`):

```bash
npm run dev:frontend
```

Verify liveness and database/`pgvector` readiness:

```bash
curl http://localhost:4000/api/health
curl http://localhost:4000/api/ready
```

### 5. Verification Scripts

```bash
npm test         # Runs 20 unit tests; runs 5 additional DB integration tests when DATABASE_URL is set
npm run typecheck
npm run lint
npm run build
```

- **CI & Unit-Only Mode:** GitHub Actions runs `npm test` without `DATABASE_URL` credentials, executing the 20 unit tests and skipping the real PostgreSQL suite cleanly. You can force unit-only mode locally with `SKIP_DB_INTEGRATION_TESTS=true npm test`.
- **Integration Safety:** Real database integration tests refuse to run when `NODE_ENV=production` and assert `current_database() === "satark_ai"`, cleaning up their synthetic test records after execution.

---

## Operational Limitations

- **Single-Instance Rate Limiting:** `backend/src/middleware/rateLimiter.ts` enforces per-IP limits using a bounded in-memory LRU `Map` (`maxTrackedKeys`, default `10_000`) within each Node.js process. In future multi-instance or horizontally scaled deployments behind a load balancer, replace or back this limiter with a shared store (such as Redis) to enforce global limits across instances.
