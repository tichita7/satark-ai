-- Satark AI — Initial PostgreSQL + pgvector Schema (Migration 001)
-- Privacy-first: raw user messages, screenshots, URLs, OTPs, and PII are never persisted by default.
-- Embedding dimension placeholder vector(768) is aligned to EMBEDDING_DIMENSIONS by the migration runner.

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS vector;

-- 1. Official Advisory Sources & Citation References
CREATE TABLE IF NOT EXISTS advisory_sources (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  short_name TEXT NOT NULL,
  authority_type TEXT NOT NULL CHECK (
    authority_type IN ('government', 'regulator', 'law_enforcement', 'cert', 'other')
  ),
  official_url TEXT NOT NULL,
  country_code CHAR(2) NOT NULL DEFAULT 'IN',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_advisory_sources_active
  ON advisory_sources (is_active, authority_type);

-- 2. Official Advisory Documents (with duplicate-document prevention)
CREATE TABLE IF NOT EXISTS advisory_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source_id UUID NOT NULL REFERENCES advisory_sources(id) ON DELETE RESTRICT,
  external_ref TEXT,
  title TEXT NOT NULL,
  language TEXT NOT NULL CHECK (language IN ('en', 'hi', 'hinglish', 'multilingual')),
  scam_category TEXT NOT NULL,
  canonical_url TEXT NOT NULL,
  published_at TIMESTAMPTZ,
  last_verified_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  content_sha256 CHAR(64) NOT NULL,
  raw_summary TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'superseded', 'archived')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_advisory_documents_content_sha256 UNIQUE (content_sha256),
  CONSTRAINT uq_advisory_documents_source_url_lang UNIQUE (source_id, canonical_url, language)
);

CREATE INDEX IF NOT EXISTS idx_advisory_documents_lookup
  ON advisory_documents (scam_category, language, status);

CREATE INDEX IF NOT EXISTS idx_advisory_documents_source_published
  ON advisory_documents (source_id, published_at DESC);

-- 3. Document Chunks & pgvector Embeddings (supports hybrid semantic + keyword retrieval)
CREATE TABLE IF NOT EXISTS advisory_chunks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id UUID NOT NULL REFERENCES advisory_documents(id) ON DELETE CASCADE,
  chunk_index INTEGER NOT NULL CHECK (chunk_index >= 0),
  chunk_text TEXT NOT NULL,
  chunk_sha256 CHAR(64) NOT NULL,
  token_count INTEGER CHECK (token_count IS NULL OR token_count >= 0),
  embedding_model TEXT NOT NULL,
  embedding_dimensions INTEGER NOT NULL CHECK (embedding_dimensions > 0),
  embedding vector(768),
  search_tsv tsvector GENERATED ALWAYS AS (to_tsvector('simple', chunk_text)) STORED,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_advisory_chunks_embedding_dims CHECK (
    embedding IS NULL OR vector_dims(embedding) = embedding_dimensions
  ),
  CONSTRAINT uq_advisory_chunks_doc_index UNIQUE (document_id, chunk_index),
  CONSTRAINT uq_advisory_chunks_doc_sha256 UNIQUE (document_id, chunk_sha256)
);

CREATE INDEX IF NOT EXISTS idx_advisory_chunks_document_id
  ON advisory_chunks (document_id);

CREATE INDEX IF NOT EXISTS idx_advisory_chunks_search_tsv
  ON advisory_chunks USING GIN (search_tsv);

CREATE INDEX IF NOT EXISTS idx_advisory_chunks_embedding_hnsw
  ON advisory_chunks USING hnsw (embedding vector_cosine_ops);

-- 4. Optional Authenticated User Data (never required for guest analysis)
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT UNIQUE,
  display_name TEXT,
  preferred_language TEXT NOT NULL DEFAULT 'en' CHECK (preferred_language IN ('en', 'hi')),
  auth_provider TEXT NOT NULL DEFAULT 'local' CHECK (auth_provider IN ('local')),
  password_hash TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS user_preferences (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  preferred_theme TEXT NOT NULL DEFAULT 'light' CHECK (preferred_theme IN ('light', 'dark')),
  larger_reading_text BOOLEAN NOT NULL DEFAULT FALSE,
  auto_play_voice BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Privacy-First Analysis Metadata (no raw messages, screenshots, URLs, OTPs, or PII)
CREATE TABLE IF NOT EXISTS analysis_metadata (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id TEXT NOT NULL UNIQUE,
  input_mode TEXT NOT NULL CHECK (input_mode IN ('text', 'screenshot', 'url')),
  input_language TEXT NOT NULL CHECK (input_language IN ('en', 'hi', 'hinglish', 'unknown')),
  result_language TEXT NOT NULL CHECK (result_language IN ('en', 'hi')),
  risk_level TEXT NOT NULL CHECK (risk_level IN ('high', 'caution', 'none', 'insufficient')),
  scam_category TEXT,
  advisory_match_count INTEGER NOT NULL DEFAULT 0 CHECK (advisory_match_count >= 0),
  latency_ms INTEGER CHECK (latency_ms IS NULL OR latency_ms >= 0),
  is_guest BOOLEAN NOT NULL DEFAULT TRUE,
  user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_analysis_metadata_created_at
  ON analysis_metadata (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_analysis_metadata_risk_category
  ON analysis_metadata (risk_level, scam_category);
