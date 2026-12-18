-- Satark AI — Advisory Document Supersession Support (Migration 002)
-- Replaces the unconditional (source_id, canonical_url, language) unique constraint
-- with an active-only partial unique index so superseded revisions retain citation history.

ALTER TABLE advisory_documents
  DROP CONSTRAINT IF EXISTS uq_advisory_documents_source_url_lang;

ALTER TABLE advisory_documents
  ADD COLUMN IF NOT EXISTS superseded_by UUID REFERENCES advisory_documents(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS superseded_at TIMESTAMPTZ;

CREATE UNIQUE INDEX IF NOT EXISTS uq_advisory_documents_active_source_url_lang
  ON advisory_documents (source_id, canonical_url, language)
  WHERE status = 'active';

CREATE INDEX IF NOT EXISTS idx_advisory_documents_status_verified
  ON advisory_documents (status, last_verified_at DESC);
