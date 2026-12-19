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
- **LLM Integration & Agentic Scam Analysis Engine (`Phase 3C`):**
  - Pluggable `GroqLlmProvider` targeting Groq's free-tier `openai/gpt-oss-120b` (`128K` context, strict `json_schema` structured outputs, bounded retries, timeouts, daily RPD budget guard, and token/latency telemetry without sensitive payload logging), with automatic `deterministic_rag_fallback` when `GROQ_API_KEY` is unconfigured or quota/provider errors occur.
  - Bounded stateful `LangGraph.js` workflow (`preprocess` -> conditional `early_exit` / `fail_closed_privacy` / `retrieve_narrow` -> conditional 1-hop `retrieve_broad` -> `llm_assess` or `deterministic_fallback` -> `finalize_grounding`), capped at `maxSteps = 8` (`recursionLimit = 12`).
  - Deterministic EN/HI/Hinglish scam signal detector across all six categories (`digital-arrest`, `upi`, `banking`, `jobs`, `impersonation`, `courier`) enforcing risk floors, verified advisory citations (`advisory_documents` IDs only), allowlisted Indian cyber-reporting resources (`1930`, `cybercrime.gov.in`, `sancharsaathi.gov.in`, `cms.rbi.org.in`), and prohibition of safety guarantees.
  - `POST /api/analyze/text` guest-accessible endpoint with Zod request validation (`15–4000` chars), bounded concurrency semaphore (`503 ANALYSIS_BUSY` + `Retry-After`), overall request timeout (`504`), client-abort cancellation (`499`), and privacy-first `analysis_metadata` persistence.
- **Multimodal Screenshot OCR & Local URL Security Engine (`Phase 4`):**
  - Local offline screenshot OCR (`TesseractOcrEngine` using pinned `eng` + `hin` models via `@tesseract.js-data/eng` and `@tesseract.js-data/hin`, `sharp` EXIF orientation normalization + grayscale/contrast preprocessing, streaming `busboy` multipart parsing, PNG/JPEG/WebP magic-byte verification, decompression-bomb pixel caps, bounded worker pool, and abort/timeout cleanup).
  - Purely local URL heuristic engine (`urlSecurityAnalyzer` backed by `tldts` PSL parsing) detecting brand impersonation/typosquatting, Unicode homographs/Punycode, raw IP hosts, embedded `@` credentials, shorteners, risky TLDs/`.apk` downloads, misleading subdomains, non-standard ports, dangerous schemes, and obfuscation without ever resolving, visiting, or fetching submitted URLs.
  - Multimodal LangGraph workflow routing + `POST /api/analyze/image` and `POST /api/analyze/url` API contracts aligned with `POST /api/analyze/text`.

### Planned for Future Phases (Not Yet Implemented)
- Connecting the Next.js `/analyze` frontend workspace (`Text`, `Screenshot`, and `URL` modes) to live backend endpoints.
- Optional authenticated user accounts and server-synced preferences.

---

## Architecture & Database Overview

```text
Satark AI/
├── design-reference/      # Read-only Google Stitch HTML & screenshot references
├── frontend/              # Next.js App Router + React + TypeScript + Tailwind CSS
├── backend/               # Express.js + TypeScript API server, DB & RAG pipeline
│   ├── src/
│   │   ├── ai/            # Gemini embedding provider (768d) & Groq structured JSON LLM provider
│   │   ├── analysis/      # Scam signal detector, LangGraph workflow, grounding, allowlist & eval
│   │   ├── config/        # Zod-validated environment configuration
│   │   ├── controllers/   # HTTP request handlers
│   │   ├── db/            # Pool, SSL normalization, pgvector helper, safety guard, migrations
│   │   ├── ingestion/     # Verified manifest, SSRF-safe fetcher, HTML/PDF extractors, chunker
│   │   ├── middleware/    # CORS, request context, rate limiter, multipart upload, Zod, errors
│   │   ├── ocr/           # Magic-byte/pixel validation, sharp preprocessing & pinned Tesseract pool
│   │   ├── repositories/  # Parameterized SQL repositories (vector, FTS, supersession, metadata)
│   │   ├── retrieval/     # Privacy-first query sanitizer, hybrid RRF retriever, eval runner
│   │   ├── routes/        # Express API routers
│   │   ├── schemas/       # Shared Zod validation schemas
│   │   ├── services/      # Orchestrator & readiness services
│   │   ├── url/           # Zero-network PSL heuristic URL security analyzer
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

### Phase 3B, 3C & 4 Dependencies Added (`backend`)
- `@google/genai` — Google Gemini SDK for `gemini-embedding-001` (`768`d MRL output)
- `@langchain/langgraph` & `@langchain/core` — Bounded stateful agentic analysis graph with conditional routing
- `tesseract.js`, `@tesseract.js-data/eng`, `@tesseract.js-data/hin` — Version-pinned offline English/Hindi OCR without runtime downloads
- `sharp` — EXIF orientation normalization, grayscale contrast preprocessing, and pixel-bomb protection
- `tldts` — Local Public Suffix List (PSL) domain/subdomain parser without DNS lookups
- `busboy` — Streaming multipart upload parser with strict file/byte caps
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
  GROQ_API_KEY=YOUR_GROQ_API_KEY
  GROQ_MODEL=openai/gpt-oss-120b
  GROQ_MAX_RPD=95
  ANALYSIS_TIMEOUT_MS=25000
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

### 5. Agentic Scam Analysis API & Held-Out Evaluation

```bash
# Live Groq LLM + Neon RAG evaluation (refuses silent fallback):
npm run agent:eval --workspace=backend

# Explicit deterministic RAG fallback benchmark without LLM calls:
npm run agent:eval --workspace=backend -- --fallback-only
```

- **Endpoint:** `POST /api/analyze/text`
  - **Request body:** `{ "textContent": string (15..4000), "resultLanguage": "en" | "hi" }`
  - **Response data:** `AnalysisResult`-aligned payload (`riskLevel`: `high | caution | none | insufficient`, `scamCategory`, localized `assessmentTag` / `categoryLabel`, grounded `warningSigns`, cited `explanations`, `actions`, `actionsToAvoid`, `advisories`, allowlisted `reportingResources`, `uncertaintyNote`, masked `sanitizedSnippet`, and execution `meta`).
- **Observed Held-Out Evaluation (`18` EN / HI / Hinglish / benign cases):**
  - **`live_groq_llm` (`openai/gpt-oss-120b` + Neon `pgvector` + Gemini RAG):**
    - LLM-eligible cases: `14/14` succeeded (`0` silent fallbacks) + `4/4` benign/insufficient early-exit cases
    - Scam classification accuracy: `1.000`, Precision / Recall / F1: `1.000 / 1.000 / 1.000`
    - High-risk false negatives: `0`, Benign false positives: `0`
    - Citation validity / Claim support / Structured output success: `1.000 / 1.000 / 1.000`
    - Privacy leakage / Safety guarantee violations: `0 / 0`
    - Latency: `2752.28 ms` avg (`p95`: `6372 ms`)
    - Groq usage: `15` requests (including `1` recovered transient `429` retry), `16,556` prompt + `11,310` completion (`27,866` total) tokens; Gemini embeddings: `13` requests (`865` estimated input tokens)
  - **`deterministic_rag_fallback` (`--fallback-only`, `model: null`):**
    - Scam classification accuracy: `1.000`, Precision / Recall / F1: `1.000 / 1.000 / 1.000`
    - High-risk false negatives: `0`, Benign false positives: `0`
    - Citation validity / Claim support / Structured output success: `1.000 / 1.000 / 1.000`
    - Privacy leakage / Safety guarantee violations: `0 / 0`
    - Latency: `867.67 ms` avg (`p95`: `4702 ms`)
  - **Mocked Groq LLM CI unit evaluation:** Verifies strict `json_schema` request formatting, 429 retry, Zod output validation, fail-closed privacy block, non-silent live eval guard, adaptive RAG broadening, deterministic risk floor enforcement, offline OCR, and URL heuristics offline.

### 6. Multimodal URL & Screenshot OCR Evaluation (`Phase 4`)

```bash
# Synthetic URL regression evaluation (16 cases; refuses silent fallback):
npm run url:eval --workspace=backend

# Untouched independent URL evaluation (12 unseen cases):
npm run url:eval --workspace=backend -- --dataset=independent

# Synthetic Screenshot OCR regression evaluation (7 cases):
npm run ocr:eval --workspace=backend

# Untouched independent Screenshot OCR evaluation (5 unseen cases):
npm run ocr:eval --workspace=backend -- --dataset=independent
```

- **New Endpoints:**
  - `POST /api/analyze/url`: Accepts `{ "url": string (4..2048), "resultLanguage": "en" | "hi" }`; runs static PSL heuristics + RAG + Groq LLM without network fetches and echoes masked snippet + non-PII `urlMetadata`.
  - `POST /api/analyze/image`: Accepts `multipart/form-data` (`screenshot` field, PNG/JPEG/WebP up to `OCR_MAX_FILE_BYTES`, strict part/field/total-byte/timeout limits); validates magic bytes, rejects animated multi-frame images and decompression bombs (`OCR_MAX_INPUT_PIXELS`), runs local `eng+hin` OCR, routes low-confidence unreadable results conservatively (`insufficient`), and returns non-PII `ocrMetadata`.
- **Observed Live Evaluation (`live_groq_llm` + Neon RAG):**
  - **Regression / Calibration Suites** *(some cases informed official-domain path allowlist refinements)*:
    - **URL (`16` cases):** `11/11` LLM-eligible succeeded (`0` fallbacks) + `5/5` benign early-exit; Precision / Recall / F1: `1.000 / 1.000 / 1.000`, `indicatorRecall: 1.000`, `falsePositives: 0`, `falseNegatives: 0`, `scamCategoryAccuracy: 0.909`, avg latency `3611.19 ms` (`11` Gemini / `14` Groq calls, `24,103` total tokens).
    - **Screenshot OCR (`7` cases):** `5/5` LLM-eligible succeeded (`0` fallbacks) + `2/2` early-exit; `avgCer: 0.000`, `avgWer: 0.000`, `riskAssessmentAccuracy: 1.000`, `scamCategoryAccuracy: 1.000`, RSS memory `273 MB` (`5` Gemini / `8` Groq calls, `9,804` total tokens).
  - **Untouched Independent Suites** *(no rule tuning applied to these cases)*:
    - **URL (`12` unseen cases: `7` malicious, `5` official portals):** `7/7` LLM-eligible succeeded (`0` fallbacks) + `5/5` benign early-exit; Precision / Recall / F1: `1.000 / 1.000 / 1.000`, `indicatorRecall: 1.000`, `scamCategoryAccuracy: 1.000`, `falsePositives: 0`, `falseNegatives: 0`, `privacyViolations: 0`, avg latency `2270.50 ms` (`7` Gemini / `7` Groq calls, `14,980` total tokens).
    - **Screenshot OCR (`5` unseen EN/HI/mixed/EXIF-rotated/benign renders):** First pass caught `1/4` Hindi Zod string max-length overflow cleanly via our strict non-fallback guard; after relaxing Devanagari length limits in `structuredAssessmentOutputSchema` (`rules` unchanged), `4/4` LLM-eligible succeeded (`0` fallbacks) + `1/1` benign early-exit, `avgCer: 0.000`, `avgWer: 0.000`, `riskAssessmentAccuracy: 1.000`, `scamCategoryAccuracy: 1.000`, RSS memory `265 MB` (`4` Gemini / `4` Groq calls, `8,322` total tokens).

### 7. Development Servers & Verification Scripts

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
- **Groq Free-Tier & Zero Data Retention (ZDR):** `GroqLlmProvider` sends only locally derived canonical scam descriptors, structured signal codes/metadata, and retrieved official advisories (never raw user text, `sanitizedSnippet`, OTPs, handles, or URLs). Free-tier `openai/gpt-oss-120b` enforces `100` RPD and `8,000` TPM (with internal reasoning tokens counted toward `max_completion_tokens`). Groq does not train on API inputs by default; enabling free self-serve Zero Data Retention in Groq Console Data Controls further prevents request logging.
- **Single-Instance Rate Limiting & Concurrency Guard:** `backend/src/middleware/rateLimiter.ts` stores per-IP counters in a bounded in-memory LRU `Map` (`maxTrackedKeys`, default `10_000`) per Node process, and `AnalysisOrchestrator` caps concurrent in-flight analyses via `GROQ_MAX_CONCURRENT`; horizontal scaling across multiple instances will require a shared backing store.
- **Screenshot OCR & Static URL Limitations:** Synthetic SVG renders achieve near-zero CER/WER in clean conditions, whereas real mobile camera photos (skew, glare, decorative fonts, heavy compression) can degrade OCR accuracy and trigger `low_confidence` or `insufficient_ocr_text`. Static URL heuristics intentionally never visit, resolve DNS, or fetch target pages, so newly registered lookalike domains without suspicious keywords or obfuscation will not trigger false certainty (`Satark AI` never guarantees any URL or screenshot is safe).
- **Official Source Restrictions:** Automated ingestion strictly respects HTTP `403`/WAF boundaries and reproduction policies (e.g., CERT-In requires written clearance prior to bulk republication and is excluded from automated body ingestion).
