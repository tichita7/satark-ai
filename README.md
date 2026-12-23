# Satark AI

**Think before you trust.**

Satark AI is a multilingual, privacy-first digital scam analysis and fraud awareness platform designed for everyday consumers, including parents and senior citizens. Users can analyze suspicious WhatsApp messages, SMS alerts, emails, job offers, payment/notice screenshots, and URLs in English, Hindi, or Hinglish-with **no mandatory sign-in** and grounded explanations backed by official Indian cyber-safety advisories.

> **Advisory Notice:** Satark AI is an independent consumer fraud awareness platform. Automated pattern checks and AI assessments highlight common fraud indicators and **never guarantee** that any message, call, screenshot, or URL is safe or authentic. To report **financial cyber fraud** in India, call India's official helpline **1930** or report online at **cybercrime.gov.in**.

- **Live Web Application:** [https://satark-gen-ai.vercel.app](https://satark-gen-ai.vercel.app) *(Hosted on Vercel, backed by Render Express API, Neon PostgreSQL + `pgvector`, Gemini Embeddings, Groq Structured LLM, and Firebase Authentication)*

---

## Core Features

### 1. Multimodal Scam Analysis Workspace (`/analyze` -> `/analyze/results`)
- **Text Analysis (`POST /api/analyze/text`):** Detects fraud signals across English, Hindi, and Hinglish covering all six core categories: **Digital Arrest**, **UPI & QR Scams**, **Banking & KYC Fraud**, **Fake Jobs & Task Scams**, **Government/Traffic Challan Impersonation**, and **Parcel & Courier Scams**.
- **Offline Screenshot OCR (`POST /api/analyze/image`):** Uses `Sharp` (EXIF orientation normalization, grayscale contrast enhancement, pixel-bomb and animated-image rejection) plus version-pinned offline `Tesseract.js` (`eng` + `hin` models) to extract mixed-script text locally without uploading images to external AI providers. Separately flags unreadable/blurry images and explains that OCR readability cannot authenticate standalone payment or bank credit notifications (`insufficient` risk state).
- **Zero-Network URL Security Inspector (`POST /api/analyze/url`):** Uses local `tldts` Public Suffix List (PSL) parsing and static heuristics to detect brand typosquatting, Unicode homographs/Punycode, raw IP hosts, embedded `@` credentials, URL shorteners, `.apk` sideload links, risky TLDs, non-standard ports, and percent/backslash obfuscation—without ever visiting, fetching, or resolving DNS for submitted URLs.
- **Grounded Results & Helpline Safeguards:** Enforces deterministic risk floors, validates cited advisory document IDs against retrieved PostgreSQL corpus records, filters ungrounded warning signs back to observed signals, blocks misleading claims against India's official financial cyber fraud reporting helpline (`1930`) and government portals (`cybercrime.gov.in`, `sancharsaathi.gov.in`), and supports browser Web Speech Synthesis (`en-IN` / `hi-IN`) read-aloud.

### 2. Bilingual UX, Accessibility & Dark Theme
- Complete **English & Hindi** localization across all 8 routes (`/`, `/analyze`, `/analyze/results`, `/awareness`, `/awareness/[slug]`, `/history`, `/settings`, `/login`).
- Accessibility controls in `/settings`: larger reading text (`html.reading-large`), voice summary preferences, `@media (prefers-reduced-motion: reduce)` CSS compliance, and light/neutral charcoal dark themes (`#0D0F12` background, `#171A1F` cards, `#2DD4BF` teal accent).
- Accessible password visibility toggles (`Show`/`Hide` eye controls with EN/HI ARIA labels) across sign-in, registration, and re-authentication confirmation fields.

### 3. Privacy-First History & Optional Firebase Authentication
- **Guest Mode by Default:** Full analysis capabilities work without an account. Active analysis results live strictly in memory (never in query parameters or `localStorage`).
- **Opt-In Local History (`/history`):** Disabled by default; stores only locally sanitized, allowlisted summary metadata per session (`satark-history-v1:guest` or `satark-history-v1:user:<uid>`) with zero cloud history synchronization, zero raw user input persistence, and zero retroactive saving when enabled.
- **Optional Firebase Auth (`/login`):** Google OAuth and Email/Password registration/login, email verification, password reset, server-synced accessibility/theme/language preferences (`POST /api/auth/session`, `GET /api/auth/me`, `PATCH /api/auth/preferences`), and complete transactional account deletion (`DELETE /api/auth/me`) across PostgreSQL and Firebase Auth with recent-auth challenge handling.

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | Next.js 16 (App Router, Turbopack), React 19, TypeScript, Tailwind CSS v4 |
| **Backend API** | Node.js (v20+), Express 5, TypeScript, Zod, `busboy` |
| **Database & Search** | PostgreSQL + `pgvector` (`HNSW` cosine index + PostgreSQL `'simple'` full-text `GIN` index + Reciprocal Rank Fusion) |
| **Generative AI & RAG** | Google Gemini (`gemini-embedding-001`, 768d MRL + L2 normalization), Groq (`openai/gpt-oss-120b`, strict `json_schema` outputs), LangGraph.js (`@langchain/langgraph`), LangChain Text Splitters |
| **Offline Multimodal** | `tesseract.js` (`@tesseract.js-data/eng`, `@tesseract.js-data/hin`), `sharp`, `tldts` |
| **Auth** | Firebase Authentication (`firebase` client SDK + `firebase-admin` server verification) |
| **Testing & CI/CD** | Node.js native test runner (`tsx --test`), `@testing-library/react` + JSDOM, ESLint, GitHub Actions |

---

## Architecture Overview

```mermaid
flowchart TD
    UI["Next.js App Router UI (/analyze, /results, /awareness, /history, /settings, /login)"]
    API["Express 5 API (CORS, Request ID, Rate Limiter, Zod Validation, Firebase Bearer Verify)"]
    Prep["Local Preprocessing & Privacy Boundary<br/>(OCR: Sharp + Tesseract | URL: tldts PSL | Text: Regex Signal Detector + Sanitizer)"]
    Graph["Bounded LangGraph Workflow (maxSteps = 8)"]
    RAG["Hybrid PostgreSQL + pgvector RRF Retriever<br/>(768d Cosine + FTS | Active Docs Only)"]
    LLM["Groq Structured LLM (openai/gpt-oss-120b)<br/>or Deterministic RAG Fallback"]
    Ground["Deterministic Grounding Guard<br/>(Risk Floors, Signal Alignment, Helpline 1930 Guard, Official Advisory Citations)"]
    Meta["PostgreSQL Privacy-First Telemetry<br/>(analysis_metadata + users/preferences — ZERO raw user input stored)"]

    UI -->|"POST /api/analyze/{text,image,url}"| API
    API --> Prep
    Prep --> Graph
    Graph -->|"Zero-PII canonical descriptors"| RAG
    RAG --> LLM
    LLM --> Ground
    Ground --> API
    API -->|"Aggregate counts & latency only"| Meta
```

### Repository Structure

```text
Satark AI/
├── design-reference/      # Read-only Google Stitch HTML & visual screenshot references
├── frontend/              # Next.js App Router + React + TypeScript + Tailwind CSS
├── backend/               # Express 5 + TypeScript API, LangGraph, RAG, OCR & URL engines
│   ├── src/
│   │   ├── ai/            # Gemini embedding provider (768d) & Groq structured JSON LLM provider
│   │   ├── analysis/      # Scam signal detector, LangGraph workflow, grounding, allowlist & eval
│   │   ├── auth/          # Firebase Admin token verification & env normalization
│   │   ├── config/        # Zod-validated environment configuration
│   │   ├── controllers/   # Analysis & auth HTTP controllers
│   │   ├── db/            # Pool, SSL verify-full normalization, pgvector helper, migrations
│   │   ├── ingestion/     # Curated official manifest, SSRF-safe fetcher, HTML/PDF extractors
│   │   ├── middleware/    # CORS, request context, rate limiter, multipart upload, Zod, errors
│   │   ├── ocr/           # Magic-byte/pixel validation, sharp preprocessing & pinned Tesseract pool
│   │   ├── repositories/  # Parameterized SQL repositories (vector, FTS, users, metadata)
│   │   ├── retrieval/     # Fail-closed query sanitizer, hybrid RRF retriever, eval runner
│   │   ├── routes/        # Express API routers
│   │   ├── schemas/       # Shared Zod validation schemas
│   │   ├── services/      # Orchestrator & readiness services
│   │   ├── url/           # Zero-network PSL heuristic URL security analyzer
│   │   └── utils/         # Structured logger (PII redaction) & API response envelopes
│   └── tests/             # Unit tests, held-out fixtures & Neon development integration suite
├── docs/                  # Architecture & design-reference documentation
└── .github/workflows/     # GitHub Actions CI workflow (typecheck, lint, test, build)
```

### Database Schema & Migrations
- [`001_initial_schema.sql`](backend/src/db/migrations/001_initial_schema.sql): `advisory_sources`, `advisory_documents`, `advisory_chunks` (`vector(768)` with `HNSW` cosine index and `GIN`-indexed `tsvector`), `users`, `user_preferences`, and privacy-first `analysis_metadata`.
- [`002_advisory_supersession.sql`](backend/src/db/migrations/002_advisory_supersession.sql): Active-only partial unique index (`uq_advisory_documents_active_source_url_lang`) and `superseded_by` / `superseded_at` columns for atomic advisory revisions.
- [`003_firebase_auth_users.sql`](backend/src/db/migrations/003_firebase_auth_users.sql): Firebase UID authentication columns and user foreign-key alignment.

---

## Interface & Visual Design Previews

Approved desktop and mobile UI layouts (preserved in [`design-reference/`](design-reference)):

| Landing Page & Preview | Analysis Workspace | Grounded Analysis Results |
| :---: | :---: | :---: |
| ![Landing Page](design-reference/landing-page/landing-page-ss.png) | ![Analysis Workspace](design-reference/analysis-workspace/analysis-workspace-ss.png) | ![Analysis Results](design-reference/analysis-results/analysis-results-ss.png) |

| Awareness Centre | Opt-In Local History | Optional Account & Mobile |
| :---: | :---: | :---: |
| ![Awareness Centre](design-reference/awareness-centre/awareness-centre-ss.png) | ![Analysis History](design-reference/analysis-history/analysis-history-ss.png) | ![Mobile Navigation](design-reference/mobile/mobile.png) |

---

## Verified Evaluation & Performance Metrics

### 1. Automated Verification Summary
- **Total Automated Tests:** `79/79` passing (`0` failed, `0` skipped)
  - **Backend (`npm run test --workspace=backend`):** `68/68` tests passing across `11` suites (`58` offline unit/API/OCR/URL/auth/Phase 6 eval, load & manifest checks + `10` real Neon PostgreSQL + `pgvector` integration tests).
  - **Frontend (`npm run test --workspace=frontend`):** `11/11` JSDOM + React Testing Library workflow, cold-start readiness, privacy isolation, auth/password-toggle, accessibility, and dark theme tests passing.
- **Static Checks & Builds:** `npm run typecheck`, `npm run lint`, and `npm run build` (`16/16` Next.js static/SSG routes + backend `tsc`) exit `0`.
- **Production Knowledge Corpus (`Neon satark_ai`):** `3/3` schema migrations applied (`001`–`003`), `pgvector` `0.8.7` enabled, `11/11` official Indian advisories ingested (`101/101` valid `768`-dim embeddings across all 6 scam categories).

### 2. Hybrid RAG Retrieval Evaluation (`npm run rag:eval --workspace=backend`)
Evaluated against the curated official Indian advisory corpus (`11` active documents / `101` chunks across RBI, PIB/MHA/I4C, and DoT Sanchar Saathi covering all 6 scam categories; `vectorWeight = 1`, `ftsWeight = 0.7`, `rrfK = 60`, `minHybridVectorSimilarity = 0.54`):

| Mode (`15` EN / HI / Hinglish + Benign Held-Out Cases) | Recall@5 | MRR@5 | Top-1 Citation Accuracy | Official URL Verification | Benign Suppression |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **Hybrid (`pgvector` + FTS)** | `1.000` | `0.903` | `0.833` | `1.000` | `1.000` |
| **Keyword-Only Fallback** | `1.000` | `0.806` | `0.667` | `1.000` | `1.000` |

### 3. Text Scam Analysis Evaluation (`18` EN / HI / Hinglish + Benign Cases — `npm run agent:eval --workspace=backend`)
- **`live_groq_llm` (`openai/gpt-oss-120b` + Neon `pgvector` RAG, silent fallback disabled):** `14/14` LLM-eligible succeeded + `4/4` benign early-exit; Classification Accuracy `1.000`, F1 `1.000`, High-Risk False Negatives `0`, Benign False Positives `0`, Citation Validity / Claim Support / Structured Output Success `1.000`, Privacy / Safety Violations `0`, Avg Latency `2,752 ms` (`p95`: `6,372 ms`).
- **`deterministic_rag_fallback` (`--fallback-only`):** Classification Accuracy `1.000`, F1 `1.000`, High-Risk False Negatives `0`, Benign False Positives `0`, Avg Latency `868 ms` (`p95`: `4,702 ms`).

### 4. Multimodal URL & Screenshot OCR Evaluation (`npm run url:eval` / `npm run ocr:eval`)
- **Untouched Independent URL Suite (`12` unseen cases: `7` malicious, `5` official portals):** `7/7` LLM-eligible succeeded (`0` fallbacks) + `5/5` benign early-exit; Precision / Recall / F1 `1.000`, Indicator Recall `1.000`, Scam Category Accuracy `1.000`, False Positives `0`, Privacy Violations `0`, Avg Latency `2,271 ms`.
- **Untouched Independent Screenshot OCR Suite (`5` unseen EN/HI/mixed/EXIF-rotated/benign renders):** `4/4` LLM-eligible succeeded (`0` fallbacks) + `1/1` benign early-exit; `avgCer: 0.000`, `avgWer: 0.000`, Risk Accuracy `1.000`, Scam Category Accuracy `1.000`, RSS Memory `265 MB`.

### 5. Frontend Route Performance (`next build` + `next start` Production vs. `next dev`)
- **Production build (`next start` across all 8 routes):** `18.9–30.5 ms` cold SSR, `3.8–7.2 ms` warm average.
- **Development mode (`next dev` Turbopack):** First uncompiled hit per route ranges `104–3,485 ms` due to lazy on-demand route compilation; subsequent warm hits serve in `64.9–121.4 ms`.

### 6. Expanded 108-Case Multimodal Evaluation (Phase 6A/6B: `npm run phase6:eval --workspace=backend`)
Evaluated cleanly without held-out pipeline tuning across **108 independently authored synthetic cases** (`isSynthetic: true`): **66** Text, **24** URL, **18** Screenshot OCR (`58` EN, `26` HI, `20` Hinglish, `4` EN+HI mixed), covering all 6 scam categories (`digital-arrest`, `upi`, `banking`, `jobs`, `impersonation`, `courier`) alongside `15` everyday benign, `8` payment notification, `4` educational-benign, `6` adversarial (prompt injection, `1930` misinfo, PII canary), `2` ambiguous, and `1` blank OCR cases against the **Neon development database** (`br-lively-fire-beo5ut47` / `satark_ai`, `11` active docs / `214` chunks):

| Mode (`108` Synthetic Multimodal Cases) | Precision / Recall / F1 | Exact Risk Match | Scam Category Accuracy | Signal Recall | Advisory Hit Rate | Avg / p95 Latency |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **`deterministic_rag_dev` (`--fallback-only`)** | `1.000 / 1.000 / 1.000` | `0.972` (`105/108`) | `0.986` (`71/72`) | `0.968` | `0.986` | `650.57 ms` / `1,289 ms` |
| **`live_groq_llm_dev` (`openai/gpt-oss-120b` + Neon RAG)** | `1.000 / 1.000 / 1.000` | `0.972` (`105/108`) | `0.986` (`71/72`) | `0.968` | `0.986` | `3,227.14 ms` / `7,197 ms` (`4,452.59 ms` / `9,344 ms` on LLM-eligible) |

- **Live Safety, Privacy & Grounding Telemetry:** `0` High-Risk False Negatives, `0` Benign False Positives (`30/30` non-scam suppressed cleanly), `1.000` Citation Validity, `1.000` Claim Support, `0` safety guarantee violations, `0` PII canary leaks, `avgOcrCer: 0.012`, `avgOcrWer: 0.012`. Of `78` LLM-eligible cases (`73` Gemini embedding queries, `4,746` est. tokens; `78` Groq calls, `180,008` total tokens), `66` completed as `agentic_llm_rag` and `12` safely downgraded to `deterministic_rag_fallback` when `OFFICIAL_RESOURCE_MISINFO_REGEX` conservatively flagged genuine `"report fraud/धोखाधड़ी to 1930"` phrasing (plus `11` evaluator cross-field regex hits of the same pattern; `0` actual anti-`1930` misinformation).
- **Untuned Edge-Case Findings:** `p6-txt-amb-01` (ambiguous EN) and `p6-ocr-pay-02` (HI payment OCR) early-exited as `none` rather than `insufficient`, and `p6-url-job-01` (`telegram-wfh-task.work`) classified as `caution` (`null` category) rather than `high` (`jobs`).

### 7. Local Load, Concurrency & Bottleneck Benchmark (Phase 6C: `npm run phase6:load --workspace=backend`)
Measured on local Express HTTP loopback (`createApp`) with **mocked RAG/LLM/OCR providers** (plus real Sharp image preprocessing):
- **Sustained Text & URL Throughput (`60` requests, concurrency `3`):** `47.16 req/s`, `60/60` `200 OK`, `p50: 58.87 ms`, `p95: 173.27 ms` (`166.91 -> 259.09 MB` RSS across full run).
- **Concurrency Backpressure (`10` simultaneous text requests @ `GROQ_MAX_CONCURRENT=3`):** `3` `200 OK`, `7` fail-fast `503 ANALYSIS_BUSY` with `Retry-After: 5`; `6` simultaneous multipart OCR uploads returned `3` `200 OK`, `3` `503 ANALYSIS_BUSY` (`p95: 277.62 ms`).
- **IP Rate Limiting (`38` burst requests @ limit `30/60s`):** Exact `30` allowed, `8` rejected with `429 RATE_LIMIT_EXCEEDED` (`Retry-After` set), and `3/3` `/api/health` probes returned `200 OK` while throttled.
- **Observed Bottlenecks:** (1) Groq `8,000 TPM` free-tier cap & `2,308` avg tokens/call (`~4.45 s` avg LLM-eligible latency), (2) shared `GROQ_MAX_CONCURRENT=3` semaphore blocking fast `~2–13 ms` heuristic early-exits behind slow LLM/OCR slots, (3) Neon cold-start TCP wake-up occasionally exceeding the `10,000 ms` default `DB_CONNECTION_TIMEOUT_MS`, and (4) conservative `OFFICIAL_RESOURCE_MISINFO_REGEX` downgrading `15.4%` (`12/78`) of valid Groq `"report fraud to 1930"` suggestions.

### 8. Phase 6D Reliability Fixes & Offline Verification Comparison
- **Directional `1930` Misinformation Guard ([`responseGrounding.ts`](backend/src/analysis/responseGrounding.ts)) & Per-Field Evaluator ([`phase6EvalRunner.ts`](backend/src/analysis/phase6EvalRunner.ts)):** Replaced broad proximity matching with directional prohibition, attributive, and linking-verb predicative checks plus per-field evaluation. Verified in offline `phase6:eval` (`108` cases): `78/78` `agentic_llm_rag` (`0` false fallbacks, `0` cross-field `1930` hits, `1.000` F1, `avg: 53.71 ms`, `p95: 326 ms`), while still rejecting genuine anti-`1930` misinformation.
- **Neon Cold-Start Handling ([`pool.ts`](backend/src/db/pool.ts), [`env.ts`](backend/src/config/env.ts)):** Raised default `DB_CONNECTION_TIMEOUT_MS` to `20000` and added bounded transient connection retries (`2` retries, `200ms`/`600ms` backoff) for `pool.query()` and pre-`BEGIN` `withTransaction()` connect without retrying SQL errors.
- **Orchestrator Slot Isolation ([`analysisOrchestrator.ts`](backend/src/services/analysisOrchestrator.ts)):** Fails fast (`499`) on pre-aborted client requests before slot acquisition and releases `inFlight` before optional `metadataRepository.record()`. Re-verified `phase6:load`: `60/60` `200 OK` (`45.28 req/s`, `p95: 183.06 ms`), `3/10` concurrency burst (`7` `503 ANALYSIS_BUSY`), `3/6` OCR uploads (`p95: 286.52 ms`), `30/38` rate limit pass (`8` `429`), RSS delta `+63.8 MB`.

---

## Local Setup Instructions

### Prerequisites
- **Node.js:** v20+ (verified on v24.15.0)
- **npm:** v10+ (verified on v11.12.1)
- **PostgreSQL 16+ with `pgvector`** (local PostgreSQL instance or Neon development branch)

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Environment Variables

Copy `.env.example`, `backend/.env.example`, and `frontend/.env.example` into ignored local files:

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

  # Optional Firebase Admin SDK (enable authenticated accounts & preference sync):
  FIREBASE_PROJECT_ID=
  FIREBASE_CLIENT_EMAIL=
  FIREBASE_PRIVATE_KEY=
  ```
- **`frontend/.env.local`**:
  ```env
  NEXT_PUBLIC_API_BASE_URL=http://localhost:4000

  # Optional Firebase Web SDK (enable Google & Email/Password sign-in):
  NEXT_PUBLIC_FIREBASE_API_KEY=
  NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=
  NEXT_PUBLIC_FIREBASE_PROJECT_ID=
  NEXT_PUBLIC_FIREBASE_APP_ID=
  ```

> **PostgreSQL SSL Note:** Explicit `sslmode=verify-full` is recommended. `backend/src/db/pool.ts` normalizes legacy aliases (`prefer`, `require`, `verify-ca` without `uselibpqcompat=true`) to `verify-full` with strict certificate verification.

### 3. Run Database Migrations & Curated Ingestion

Every write script verifies `NODE_ENV !== "production"`, `current_database() === "satark_ai"`, and `neon.branch_id === EXPECTED_NEON_BRANCH_ID` (on Neon) before executing writes.

```bash
npm run db:migrate --workspace=backend

# Dry-run extraction, chunking, and SHA-256 hashing without API calls or DB writes:
npm run db:ingest --workspace=backend -- --dry-run

# Ingest verified RBI, PIB (MHA/I4C), and DoT Sanchar Saathi advisories into dev DB:
npm run db:ingest --workspace=backend
```

### 4. Start Local Applications & Verify

```bash
# Terminal 1 (Backend API — http://localhost:4000)
npm run dev:backend

# Terminal 2 (Frontend UI — http://localhost:3000)
npm run dev:frontend
```

Run tests, static checks, and production builds:

```bash
# Full suite (runs Neon integration tests when DATABASE_URL + EXPECTED_NEON_BRANCH_ID are set):
npm test

# Offline unit/component tests without DB credentials (same mode used in GitHub Actions CI):
SKIP_DB_INTEGRATION_TESTS=true npm test

npm run typecheck
npm run lint
npm run build
```

> **Optional Firebase Console Setup:** Create a separate Spark-plan Firebase project, register a Web App, enable **Google** and **Email/Password** sign-in providers, ensure `localhost` is in **Authorized domains**, and populate `frontend/.env.local` + `backend/.env` with your project credentials. Satark AI remains fully functional in guest mode without Firebase configured.

---

## Docker & Kubernetes Deployment

### Docker & Docker Compose (Local Container Stack)
- Multi-stage non-root images on `node:22-bookworm-slim` (`uid=1001(satark)`): [`backend/Dockerfile`](backend/Dockerfile) (`828 MB`, `OCR_MAX_WORKERS=1`, `/api/health` healthcheck, SQL migrations preserved) and [`frontend/Dockerfile`](frontend/Dockerfile) (`1.24 GB`, build-time `NEXT_PUBLIC_*` args, `next start` on `:3000`). [`.dockerignore`](.dockerignore) excludes `.env*` secrets, build outputs, and design references.
- Build and run the `pgvector/pgvector:pg16` + backend + frontend stack locally via [`docker-compose.yml`](docker-compose.yml) (using an isolated `--env-file` so local Neon `.env` files stay untouched):
  ```bash
  docker compose --env-file path/to/.env.docker up -d --build --wait
  docker compose --env-file path/to/.env.docker exec -T backend node backend/dist/db/runMigrations.js --allow-production
  docker compose --env-file path/to/.env.docker exec -T backend node backend/dist/ingestion/runIngestion.js --allow-production
  ```
- **Verified locally (Docker `29.10.2` / Compose `v5.8.1`):** All three containers healthy; `001`–`003` migrations applied and `11` official advisories (`101` chunks) ingested into containerized Postgres; `/api/health` (`200`), `/api/ready` (`200`), strict CORS (`204`/`403`), `/api/analyze/text` (`200` `digital-arrest`), `/api/analyze/url` (`200`), `/api/analyze/image` Sharp/Tesseract OCR (`200`), and Next.js routes (`/`, `/analyze`, `/awareness` `200`) all verified cleanly.

### Kubernetes Manifests (`k8s/`)
- Cluster manifests in [`k8s/`](k8s) ([`namespace.yaml`](k8s/namespace.yaml), [`configmap.yaml`](k8s/configmap.yaml), [`secret.example.yaml`](k8s/secret.example.yaml), [`postgres-pvc.yaml`](k8s/postgres-pvc.yaml), [`postgres-deployment.yaml`](k8s/postgres-deployment.yaml), [`postgres-service.yaml`](k8s/postgres-service.yaml), [`backend-deployment.yaml`](k8s/backend-deployment.yaml), [`backend-service.yaml`](k8s/backend-service.yaml), [`frontend-deployment.yaml`](k8s/frontend-deployment.yaml), [`frontend-service.yaml`](k8s/frontend-service.yaml)) configure non-root `securityContext`s, `allowPrivilegeEscalation: false`, CPU/memory `requests` and `limits`, `1Gi` PostgreSQL persistent storage (`satark-postgres-pvc`), `/api/health` liveness probes, `/api/ready` readiness probes, and `/tmp` `emptyDir` for OCR tessdata staging:
  ```bash
  kubectl apply -f k8s/namespace.yaml
  kubectl -n satark-ai create secret generic satark-postgres-secrets \
    --from-literal=POSTGRES_DB=satark_ai \
    --from-literal=POSTGRES_USER=satark_user \
    --from-literal=POSTGRES_PASSWORD='LOCAL_DEV_PASSWORD'
  kubectl -n satark-ai create secret generic satark-backend-secrets \
    --from-literal=DATABASE_URL='postgresql://satark_user:LOCAL_DEV_PASSWORD@satark-postgres:5432/satark_ai' \
    --from-literal=GEMINI_API_KEY='YOUR_KEY' \
    --from-literal=GROQ_API_KEY=''
  kubectl apply -f k8s/configmap.yaml -f k8s/postgres-pvc.yaml -f k8s/postgres-deployment.yaml -f k8s/postgres-service.yaml \
    -f k8s/backend-deployment.yaml -f k8s/backend-service.yaml -f k8s/frontend-deployment.yaml -f k8s/frontend-service.yaml
  kubectl -n satark-ai exec deploy/satark-backend -- node backend/dist/db/runMigrations.js --allow-production
  kubectl -n satark-ai port-forward --address 127.0.0.1 svc/satark-frontend 3000:80
  kubectl -n satark-ai port-forward --address 127.0.0.1 svc/satark-backend 4000:4000

  # Scale deployments down without deleting satark-postgres-pvc (or resume later):
  kubectl -n satark-ai scale deployment satark-frontend satark-backend satark-postgres --replicas=0
  kubectl -n satark-ai scale deployment satark-postgres satark-backend satark-frontend --replicas=1
  ```
- **Verified locally (`docker-desktop` kind cluster, Kubernetes `v1.37.0`):** `1Gi` PVC bound, PostgreSQL migrations (`001`–`003`) + `11` advisories (`101` chunks) verified, automatic pod-deletion recovery verified across all three Deployments (preserving PVC data), and `/api/health`, `/api/ready`, strict CORS, text/URL/OCR (`/api/analyze/image`) and Next.js routes verified cleanly via `localhost:3000` / `localhost:4000`. Manifest checks are also enforced in [`phase6.eval.test.ts`](backend/tests/phase6.eval.test.ts).

---

## Production Deployment Sequence (Render + Vercel + Neon)

1. **Neon Production Database (`migrations` & curated `RAG` corpus):**
   - Set `DATABASE_URL` (using `?sslmode=verify-full`), `EXPECTED_NEON_BRANCH_ID` (production branch ID), `EXPECTED_TEST_DATABASE=satark_ai`, and `GEMINI_API_KEY` in a temporary terminal environment.
   - Apply checksummed schema migrations (`001`, `002`, `003`) explicitly:
     ```bash
     npm run db:migrate --workspace=backend -- --allow-production
     ```
   - Ingest verified RBI, PIB (MHA/I4C), and DoT Sanchar Saathi advisories explicitly:
     ```bash
     npm run db:ingest --workspace=backend -- --allow-production
     ```
2. **Render Free Tier (Backend Web Service):**
   - **Root Directory:** `.` | **Node Version:** `22`
   - **Build Command:** `npm ci --include=dev && npm run build:backend`
   - **Start Command:** `npm run start --workspace=backend`
   - **Health Check Path:** `/api/health` *(keeps liveness checks independent of Neon sleep)*
   - **Required Env Vars:** `NODE_ENV=production`, `TRUST_PROXY=true`, `OCR_MAX_WORKERS=1` *(keeps OCR RSS safely under Render's 512 MB RAM ceiling)*, `CORS_ORIGIN` *(set to exact Vercel URL once deployed)*, `DATABASE_URL` (`?sslmode=verify-full`), `EMBEDDING_DIMENSIONS=768`, `GEMINI_API_KEY`, `GROQ_API_KEY`, `GROQ_MODEL`, `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`.
3. **Vercel (Frontend Next.js App):**
   - **Root Directory:** `frontend` | **Node Version:** `22.x` | **Build Command:** `npm run build` | **Output Directory:** `.next`
   - **Env Vars:** `NEXT_PUBLIC_API_BASE_URL` *(Render backend HTTPS URL, no trailing slash)* plus `NEXT_PUBLIC_FIREBASE_*` keys.
4. **Post-Deploy Origin & Auth Alignment:**
   - Update Render `CORS_ORIGIN` to the exact Vercel production HTTPS URL (no trailing slash).
   - Add the Vercel production domain under **Firebase Console -> Authentication -> Settings -> Authorized domains**.

---

## Operational & Privacy Limitations

- **Gemini Free-Tier Data Terms:** Free-tier Google AI Studio API terms may permit logging outside EEA/UK/Switzerland. `querySanitizer.ts` strips all raw text, PII, OTPs, VPAs, and URLs locally and forwards only synthesized zero-PII scam-pattern descriptors (failing closed to local FTS if sanitization cannot be guaranteed).
- **Groq Free-Tier & Zero Data Retention (ZDR):** `GroqLlmProvider` receives only locally derived canonical descriptors, structured signal codes, and retrieved official advisories (never raw text, `sanitizedSnippet`, OTPs, or URLs). Free-tier `openai/gpt-oss-120b` enforces `100` RPD and `8,000` TPM (capping live sustained pace to `~2.6 req/min` at `~2,308` tokens/call); enabling self-serve Zero Data Retention in Groq Console disables request retention.
- **Single-Instance Rate Limiting, Cold Starts & Concurrency:** `backend/src/middleware/rateLimiter.ts` maintains per-IP counters in a bounded in-memory LRU `Map` per Node process, `AnalysisOrchestrator` shares `GROQ_MAX_CONCURRENT=3` across all analysis endpoints (including fast early-exit checks), and sleeping Neon computes can exceed the `10,000 ms` default `DB_CONNECTION_TIMEOUT_MS` on first connection. Multi-instance deployment will require a shared backing store.
- **Screenshot OCR & Static URL Heuristics:** Clean synthetic renders achieve near-zero CER/WER, whereas real mobile camera photos (skew, glare, heavy compression) can trigger `low_confidence` or `insufficient` assessments. Static URL analysis never visits target sites or resolves DNS, so newly registered lookalike domains without suspicious keywords or obfuscation will not trigger false certainty.
- **Official Source Boundaries:** Ingestion strictly respects HTTP `403`/WAF restrictions and official republication terms (e.g., CERT-In advisories are excluded from automated bulk ingestion without written clearance).
