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
  - Note: Frontend analysis views continue to display labeled illustrative preview results until the upcoming LLM assessment engine is wired.
- **Backend, PostgreSQL + `pgvector`, and RAG Knowledge Pipeline (`Phase 3A + Phase 3B`):**
  - Express API foundation with Zod env validation, structured JSON logging with PII/credential redaction, `X-Request-Id` propagation, restricted CORS, bounded in-memory IP rate limiting, and `GET /api/health` + `GET /api/ready` probes.
  - PostgreSQL + `pgvector` schema with checksummed transactional migrations (`001_initial_schema.sql`, `002_advisory_supersession.sql`) and explicit Neon development-branch identity verification before write workflows.
  - `GeminiEmbeddingProvider` (`@google/genai`, `gemini-embedding-001` at `768` dimensions with manual L2 normalization, `RETRIEVAL_DOCUMENT` / `RETRIEVAL_QUERY` task types, bounded retries, timeouts, and free-tier TPM/RPM throttling).
  - Curated official Indian advisory ingestion pipeline (`safeFetcher` with HTTPS allowlist + DNS private-IP SSRF checks + byte/timeout caps, `cheerio` HTML & `pdf-parse` PDF extraction, NFC Unicode normalization, `@langchain/textsplitters`, SHA-256 deduplication, and atomic supersession).
  - Privacy-first query preprocessing (`querySanitizer` derives canonical zero-PII scam-pattern queries locally and fails closed before external embedding) + `PostgresHybridKnowledgeRetriever` combining `pgvector` cosine similarity, `'simple'` full-text search, Reciprocal Rank Fusion (RRF), active-only document deduplication, and keyword-only fallback.

### Planned for Future Phases (Not Yet Implemented)
- Structured LLM risk-assessment orchestration and explanation synthesis.
- Screenshot OCR extraction and optional user accounts.

---

## Architecture & Database Overview

```text
Satark AI/
├── design-reference/      # Read-only Google Stitch HTML & screenshot references
├── frontend/              # Next.js App Router + React + TypeScript + Tailwind CSS
├── backend/               # Express.js + TypeScript API server, DB & RAG pipeline
│   ├── src/
│   │   ├── ai/            # Gemini embedding provider (L2-normalized 768d) & LLM stub
│   │   ├── config/        # Zod-validated environment configuration
│   │   ├── controllers/   # HTTP request handlers
│   │   ├── db/            # Pool, SSL normalization, pgvector helper, safety guard, migrations
│   │   ├── ingestion/     # Verified manifest, SSRF-safe fetcher, HTML/PDF extractors, chunker
│   │   ├── middleware/    # CORS, request context, rate limiter, Zod validator, errors
│   │   ├── repositories/  # Parameterized SQL repositories (vector, FTS, supersession, metadata)
│   │   ├── retrieval/     # Privacy-first query sanitizer, hybrid RRF retriever, eval runner
│   │   ├── routes/        # Express API routers
│   │   ├── schemas/       # Shared Zod validation schemas
│   │   ├── services/      # Business & readiness services
│   │   └── utils/         # Structured logger & API response envelopes
│   └── tests/             # Node test runner unit suites, fixtures, & Neon integration suite
├── docs/                  # Architecture & design-reference documentation
├── .github/workflows/     # GitHub Actions CI workflow
├── .env.example           # Root environment template
└── package.json           # Root npm workspaces configuration ("satark-ai")
```

### Database Schema & Migrations
- [`001_initial_schema.sql`](file:///d:/MyProjects/Satark%20AI/backend/src/db/migrations/001_initial_schema.sql): `advisory_sources`, `advisory_documents`, `advisory_chunks` (`vector(768)` with `HNSW` cosine index and `GIN`-indexed `tsvector`), `users`, `user_preferences`, and `analysis_metadata` (stores aggregate telemetry only; never stores raw messages, screenshots, URLs, OTPs, or PII).
- [`002_advisory_supersession.sql`](file:///d:/MyProjects/Satark%20AI/backend/src/db/migrations/002_advisory_supersession.sql): Replaces the unconditional unique `(source_id, canonical_url, language)` constraint with an active-only partial unique index (`uq_advisory_documents_active_source_url_lang`) and adds `superseded_by` / `superseded_at` columns for non-destructive advisory revisions.
- Never modify an already-applied migration file; create a new numbered migration instead.

### Phase 3B Dependencies Added (`backend`)
- `@google/genai` — Google Gemini SDK for `gemini-embedding-001` (`768`d MRL output)
- `@langchain/textsplitters` — `RecursiveCharacterTextSplitter` for Devanagari/English chunking
- `cheerio` — Server-side HTML cleaning and article text extraction
- `pdf-parse` — Official advisory PDF text extraction

---

## Local Setup, Ingestion & Evaluation

### Prerequisites
- **Node.js:** v20+ (verified on v24.15.0)
- **npm:** v10+ (verified on v11.12.1)
- **PostgreSQL 16+ with `pgvector`** (local or managed Neon development branch)

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Environment Variables

Create local env files (ignored by Git; see `.env.example` and `backend/.env.example`):

- **`backend/.env`**:
  ```env
  NODE_ENV=development
  PORT=4000
  CORS_ORIGIN=http://localhost:3000
  DATABASE_URL=postgresql://USER:YOUR_PASSWORD@HOST/satark_ai?sslmode=verify-full
  DB_SSL=false
  EMBEDDING_DIMENSIONS=768
  EXPECTED_NEON_BRANCH_ID=YOUR_DEV_BRANCH_ID
  EXPECTED_TEST_DATABASE=satark_ai
  GEMINI_API_KEY=YOUR_GEMINI_API_KEY
  GEMINI_EMBEDDING_MODEL=gemini-embedding-001
  INGEST_MAX_BYTES=10485760
  ```
- **`frontend/.env.local`**:
  ```env
  NEXT_PUBLIC_API_BASE_URL=http://localhost:4000
  ```

> **PostgreSQL SSL note:** Explicit `sslmode=verify-full` is recommended. `backend/src/db/pool.ts` also normalizes legacy aliases (`prefer`, `require`, `verify-ca` without `uselibpqcompat=true`) to `verify-full` with `rejectUnauthorized: true` to prevent `pg` SSL deprecation warnings while preserving strict certificate verification.

### 3. Migrations & Curated Knowledge Ingestion

Every database write workflow verifies `NODE_ENV !== "production"`, `current_database() === "satark_ai"`, and `neon.branch_id === EXPECTED_NEON_BRANCH_ID` (when running on Neon) before executing writes.

```bash
npm run db:migrate --workspace=backend

# Dry-run extraction, chunking, and SHA-256 hashing without Gemini API calls or DB writes:
npm run db:ingest --workspace=backend -- --dry-run

# Ingest verified RBI, PIB (MHA/I4C), and DoT Sanchar Saathi advisories into dev DB:
npm run db:ingest --workspace=backend
```

### 4. Retrieval Evaluation & Calibration

```bash
npm run rag:eval --workspace=backend
```

Evaluated against curated official corpus (`11` documents / `111` chunks across all 6 scam categories: `digital-arrest`, `upi`, `banking`, `jobs`, `impersonation`, `courier`):
- **Calibrated Hybrid Configuration:** `vectorWeight = 1.2`, `ftsWeight = 0.5`, `rrfK = 60`, `minHybridVectorSimilarity = 0.58`
- **Held-out Evaluation (`15` EN / HI / Hinglish + benign cases):**
  - Hybrid mode: `Recall@5 = 1.000`, `MRR@5 = 0.917`, Top-1 Citation Accuracy = `0.833`, Benign Suppression = `1.000`
  - Keyword-only fallback (`GEMINI_API_KEY` absent/unavailable): `Recall@5 = 1.000`, `MRR@5 = 0.819`, Top-1 Citation Accuracy = `0.667`, Benign Suppression = `1.000`
- **Observed Free-Tier API Usage:**
  - Full corpus ingestion (`111` chunks): `18` requests, `~50,975` estimated tokens (`0` rate-limit failures).
  - Subsequent unchanged re-ingestion: `0` Gemini requests (`11/11` skipped via `content_sha256`).
  - Complete tuning + held-out evaluation suite: `10` cached requests (`~689` estimated tokens).

### 5. Development Servers & Verification Scripts

```bash
npm run dev:backend     # http://localhost:4000
npm run dev:frontend    # http://localhost:3000

npm test                # Runs unit tests (+ Neon integration tests when DATABASE_URL + EXPECTED_NEON_BRANCH_ID are set)
npm run typecheck
npm run lint
npm run build
```

- **CI & Unit-Only Mode:** GitHub Actions runs `npm test` without Neon or Gemini credentials (all external calls mocked). Force unit-only mode locally with `SKIP_DB_INTEGRATION_TESTS=true npm test`.

---

## Operational & Privacy Limitations

- **Gemini Free-Tier Data Terms:** Google AI Studio free-tier terms permit Google to log/review/train on submitted payloads outside EEA/UK/Switzerland. To protect user privacy, `querySanitizer.ts` strips all raw user text, PII, OTPs, VPAs, and URLs locally and forwards only synthesized zero-PII scam-pattern descriptors (failing closed to local FTS if sanitization cannot be guaranteed).
- **Single-Instance Rate Limiting:** `backend/src/middleware/rateLimiter.ts` stores per-IP counters in a bounded in-memory LRU `Map` (`maxTrackedKeys`, default `10_000`) per Node process; horizontal scaling behind multiple instances will require a shared backing store.
- **Official Source Restrictions:** Automated ingestion strictly respects HTTP `403`/WAF boundaries and reproduction policies (e.g., CERT-In requires written clearance prior to bulk republication and is excluded from automated body ingestion).
