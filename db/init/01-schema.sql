-- =============================================================================
-- FinSight schema
-- Runs once, automatically, when the Postgres volume is first created
-- (docker-entrypoint-initdb.d). To re-run: `docker compose down -v`.
--
-- Money is stored as BIGINT minor units (fils / cents) to avoid floating-point
-- rounding errors. 1 AED = 100 minor units.
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;  -- gen_random_uuid(), crypt() for seed passwords
CREATE EXTENSION IF NOT EXISTS vector;    -- pgvector, used by the AI service for RAG

-- -----------------------------------------------------------------------------
-- Core banking
-- -----------------------------------------------------------------------------

CREATE TABLE users (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email          TEXT NOT NULL,
  full_name      TEXT NOT NULL,
  password_hash  TEXT NOT NULL,
  role           TEXT NOT NULL DEFAULT 'customer' CHECK (role IN ('customer', 'admin')),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX users_email_lower_uq ON users (lower(email));

CREATE TABLE accounts (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  account_number  TEXT NOT NULL UNIQUE,
  type            TEXT NOT NULL CHECK (type IN ('current', 'savings')),
  currency        CHAR(3) NOT NULL DEFAULT 'AED',
  balance_minor   BIGINT NOT NULL DEFAULT 0 CHECK (balance_minor >= 0),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX accounts_user_idx ON accounts (user_id);

-- One row per completed transfer. (user_id, idempotency_key) makes retries safe:
-- a client that resends the same request gets the original result back.
CREATE TABLE transfers (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id          UUID NOT NULL REFERENCES users (id),
  idempotency_key  TEXT NOT NULL,
  from_account_id  UUID NOT NULL REFERENCES accounts (id),
  to_account_id    UUID NOT NULL REFERENCES accounts (id),
  amount_minor     BIGINT NOT NULL CHECK (amount_minor > 0),
  currency         CHAR(3) NOT NULL,
  description      TEXT,
  status           TEXT NOT NULL DEFAULT 'completed' CHECK (status IN ('completed')),
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT transfers_idempotency_uq UNIQUE (user_id, idempotency_key),
  CONSTRAINT transfers_distinct_accounts CHECK (from_account_id <> to_account_id)
);
CREATE INDEX transfers_user_created_idx ON transfers (user_id, created_at DESC);

-- Immutable ledger. Every balance change produces exactly one row here.
CREATE TABLE transactions (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id           UUID NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
  transfer_id          UUID REFERENCES transfers (id),
  direction            TEXT NOT NULL CHECK (direction IN ('debit', 'credit')),
  amount_minor         BIGINT NOT NULL CHECK (amount_minor > 0),
  balance_after_minor  BIGINT NOT NULL,
  category             TEXT NOT NULL,
  description          TEXT NOT NULL,
  counterparty         TEXT,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX transactions_account_created_idx ON transactions (account_id, created_at DESC);

-- -----------------------------------------------------------------------------
-- AI / RAG
-- -----------------------------------------------------------------------------

CREATE TABLE kb_documents (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title         TEXT NOT NULL,
  source        TEXT NOT NULL,              -- file name or 'upload'
  content       TEXT NOT NULL,
  content_hash  TEXT NOT NULL UNIQUE,       -- sha256, prevents duplicate ingestion
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- The embedding column has no fixed dimension so the provider can be swapped
-- (local = 512, nomic-embed-text = 768, text-embedding-3-small = 1536).
-- Every chunk records which model produced it and queries filter on that model,
-- so vectors of different sizes are never compared.
CREATE TABLE kb_chunks (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id      UUID NOT NULL REFERENCES kb_documents (id) ON DELETE CASCADE,
  chunk_index      INT NOT NULL,
  heading          TEXT,
  content          TEXT NOT NULL,
  embedding        vector NOT NULL,
  embedding_model  TEXT NOT NULL,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT kb_chunks_doc_model_idx_uq UNIQUE (document_id, embedding_model, chunk_index)
);
CREATE INDEX kb_chunks_model_idx ON kb_chunks (embedding_model);

-- Audit trail for every assistant answer (regulated environments need this).
-- Questions are stored AFTER PII redaction.
CREATE TABLE ai_audit_log (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id             UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  question_redacted   TEXT NOT NULL,
  answer              TEXT NOT NULL,
  provider            TEXT NOT NULL,
  model               TEXT NOT NULL,
  used_account_data   BOOLEAN NOT NULL DEFAULT false,
  sources             JSONB NOT NULL DEFAULT '[]'::jsonb,
  latency_ms          INT NOT NULL,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX ai_audit_log_user_created_idx ON ai_audit_log (user_id, created_at DESC);
