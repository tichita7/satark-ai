# Satark AI

**Think before you trust.**

Satark AI is an India-first, multilingual, evidence-backed digital scam analysis and fraud awareness platform designed for everyday consumers, including parents and senior citizens.

> **Advisory Notice:** Satark AI is an independent consumer fraud awareness tool. AI assessments highlight common fraud patterns and cannot guarantee that any message, call, screenshot, or URL is safe. For cybercrime emergencies in India, call **1930** or visit **cybercrime.gov.in**.

---

## Project Status — Phase 1 (Foundation)

Currently implemented in Phase 1:
- **Monorepo workspace** (`npm` workspaces) with `frontend/`, `backend/`, `docs/`, and `.github/workflows/`.
- **Frontend foundation** (`Next.js` App Router, React, TypeScript, Tailwind CSS):
  - Centralized light/dark theme design tokens and semantic CSS variables extracted from `design-reference/`.
  - Custom Satark AI SVG logo component and SVG favicon.
  - Responsive application shell: desktop top header (`72px`), mobile compact header (`64px`), mobile 4-tab bottom navigation (`68px`), shared footer, and working light/dark theme toggle.
  - Minimal verification landing shell.
- **Backend foundation** (`Node.js`, `Express.js`, TypeScript):
  - Modular application structure (`config`, `middleware`, `routes`, `app`, `server`).
  - Environment configuration and runtime validation.
  - Centralized error handling and configurable local CORS policy.
  - `GET /api/health` endpoint and graceful shutdown (`SIGINT` / `SIGTERM`).

**Planned for future phases (not yet implemented):**
- Full product pages (Scam Analysis Workspace, Analysis Results, Scam Awareness Centre, Article View, Opt-in Local History, Settings, Optional Sign-in).
- PostgreSQL + `pgvector` database integration and official cybersecurity advisory corpus.
- Multilingual RAG pipeline, hybrid retrieval, structured LLM risk assessments, and read-aloud TTS support.

---

## Architecture Direction

```text
Satark AI/
├── design-reference/      # Read-only Google Stitch HTML & screenshot references
├── frontend/              # Next.js App Router + React + TypeScript + Tailwind CSS
├── backend/               # Express.js + TypeScript API server
├── docs/                  # Architecture & design-reference documentation
├── .github/workflows/     # GitHub Actions CI workflow
├── .env.example           # Environment variable template
└── package.json           # Root npm workspaces configuration ("satark-ai")
```

- **Frontend:** Next.js App Router, React, TypeScript, Tailwind CSS (`Plus Jakarta Sans`, `Inter`, `Noto Sans Devanagari`).
- **Backend:** Node.js, Express.js, TypeScript.
- **Database (Planned):** PostgreSQL + `pgvector`.
- **Generative AI (Planned):** Multilingual embeddings, hybrid retrieval (RAG), structured LLM outputs.

---

## Local Setup Instructions

### Prerequisites

- **Node.js:** v20+ (verified on v24.15.0)
- **npm:** v10+ (verified on v11.12.1)

### 1. Install Dependencies

Run from the repository root (`Satark AI/`):

```bash
npm install
```

### 2. Configure Environment Variables

Copy `.env.example` or create local env files as needed:
- `backend/.env` (optional for local defaults: `PORT=4000`, `NODE_ENV=development`, `CORS_ORIGIN=http://localhost:3000`)
- `frontend/.env.local` (`NEXT_PUBLIC_API_BASE_URL=http://localhost:4000`)

### 3. Run Locally

Start the backend API server (default: `http://localhost:4000`):

```bash
npm run dev:backend
```

Start the frontend Next.js dev server (default: `http://localhost:3000`):

```bash
npm run dev:frontend
```

Verify backend health:

```bash
curl http://localhost:4000/api/health
```

### 4. Verification Scripts

```bash
npm run typecheck
npm run lint
npm run build
```
