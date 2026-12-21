-- Migration 003: Firebase Authentication support on users table
-- Preserves existing local user schema while adding Firebase UID linkage,
-- email verification tracking, and sign-in provider metadata.

DO $$
DECLARE
  constraint_name_var TEXT;
BEGIN
  SELECT conname
  INTO constraint_name_var
  FROM pg_constraint
  WHERE conrelid = 'users'::regclass
    AND contype = 'c'
    AND pg_get_constraintdef(oid) ILIKE '%auth_provider%';

  IF constraint_name_var IS NOT NULL THEN
    EXECUTE format('ALTER TABLE users DROP CONSTRAINT %I', constraint_name_var);
  END IF;
END
$$;

ALTER TABLE users
  ADD CONSTRAINT users_auth_provider_check CHECK (auth_provider IN ('local', 'firebase'));

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS firebase_uid TEXT,
  ADD COLUMN IF NOT EXISTS auth_method TEXT NOT NULL DEFAULT 'password',
  ADD COLUMN IF NOT EXISTS email_verified BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS last_login_at TIMESTAMPTZ;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conrelid = 'users'::regclass
      AND conname = 'users_auth_method_check'
  ) THEN
    ALTER TABLE users
      ADD CONSTRAINT users_auth_method_check CHECK (auth_method IN ('password', 'google.com', 'unknown'));
  END IF;
END
$$;

CREATE UNIQUE INDEX IF NOT EXISTS idx_users_firebase_uid
  ON users (firebase_uid)
  WHERE firebase_uid IS NOT NULL;
