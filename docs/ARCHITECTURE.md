# Architecture

## Overview

| Service | Tech | Responsibility | Port (internal) |
|---|---|---|---|
| `web` | React 18, Redux Toolkit, Vite, nginx | SPA + reverse proxy / single origin | 80 → host 8080 |
| `api` | Node 22, Express 5, pg | Auth, accounts, ledger, transfers, insights | 4000 |
| `ai` | Node 22, Express 5, pg | Knowledge base, RAG retrieval, assistant, audit | 5000 |
| `db` | PostgreSQL 16 + pgvector | Banking data + vectors | 5432 → host 5433 |
| `ollama` *(optional)* | Ollama | Self-hosted LLM + embeddings | 11434 |

The browser only talks to nginx. nginx serves the static build and routes `/api/*` to the banking service and `/ai/*` to the AI service, so there is no CORS and only one public surface.

## Code structure (both services)

```
src/
  index.js        bootstrap: config → logger → db → services → app → listen; graceful shutdown
  config.js       zod-validated environment (fail fast)
  container.js    composition root: wires repositories into services
  app.js          Express app factory (security middleware, routes, error handler)
  middleware/     auth (JWT), validate (zod), errorHandler
  lib/            errors, logger, domain helpers (money)
  modules/<name>/
    *.routes.js       HTTP: validation, status codes; no business logic
    *.service.js      business rules; framework-free and unit-testable
    *.repository.js   SQL only; every function takes an executor (pool or tx client)
```

Because services receive their dependencies (`db`, `repo`, `provider`, ...), tests replace them with in-memory fakes. `createApp()` takes services as input, so HTTP tests need no database.

## Transfer flow

```mermaid
sequenceDiagram
  participant UI as React (TransferPage)
  participant API as api / transfers.service
  participant DB as PostgreSQL
  UI->>API: POST /api/transfers + Idempotency-Key
  API->>DB: BEGIN
  API->>DB: pg_advisory_xact_lock(user)  (serialize user's transfers)
  API->>DB: SELECT transfer by (user, key)
  alt key already used
    API-->>UI: 200 original transfer (or 409 if payload differs)
  else new
    API->>DB: SELECT accounts ... ORDER BY id FOR UPDATE
    API->>API: ownership, currency, funds, daily limit
    API->>DB: INSERT transfer, UPDATE 2 balances, INSERT 2 ledger rows
    API->>DB: COMMIT
    API-->>UI: 201 transfer
  end
  UI->>UI: RTK Query invalidates Account/Transactions/Insights tags
```

Design choices:
- **Integer minor units** (`BIGINT`) for all money. Decimal strings are used only at the API boundary.
- **Immutable ledger** with `balance_after_minor`, so balances can be audited and reconciled.
- **Idempotency** enforced by a unique constraint, which still holds when two identical requests race (the loser catches `23505` and returns the winner's result).
- **Deadlock avoidance:** rows are always locked in primary-key order.
- **404 instead of 403** for other users' accounts, so IDs cannot be probed.

## Assistant (RAG) flow

```mermaid
flowchart TD
  Q[Question] --> R[Redact PII<br/>IBAN, card, Emirates ID, email, phone]
  R --> I[Intent detection<br/>personal? topics? period? category?]
  R --> E[Embed question]
  E --> S[pgvector cosine search<br/>top-k, same embedding model, min score]
  I -->|personal money question| B[GET /api/insights/summary<br/>with user's JWT]
  S --> P[Build grounded prompt<br/>system rules + policy_context + account_data]
  B --> P
  P --> L[Provider.generate<br/>local / OpenAI / Ollama]
  L --> A[Audit log - fail closed]
  A --> O[Answer + citations + metadata]
```

### Ingestion
1. Markdown is split at headings. The heading path (e.g. `Fees and Charges > ATM withdrawal fees`) is kept for citations.
2. Paragraphs are packed into chunks of 900 characters or fewer, with a 150-character overlap. Long paragraphs are split by sentence; decimals like `4.2%` are never split.
3. `title + heading + content` is embedded, so short chunks keep their context.
4. Documents are de-duplicated by SHA-256. Chunks are tagged with `embedding_model`.

### Why the vector column has no fixed dimension
Providers produce different sizes (512 / 768 / 1536). The column is untyped `vector`, and every query filters on `embedding_model`, so vectors of different sizes are never compared. Switching providers triggers automatic re-embedding of missing documents. Trade-off: an ANN index (HNSW) needs a fixed dimension. At scale you would add a partial index per model, for example `CREATE INDEX ... USING hnsw ((embedding::vector(1536)) vector_cosine_ops) WHERE embedding_model = 'text-embedding-3-small'`.

### The `local` provider
So the project runs with zero setup, the default provider needs no network:
- **Embeddings:** signed feature hashing of stemmed unigrams and bigrams into 512 dimensions, with sub-linear TF and L2 normalization. Cosine similarity then approximates keyword overlap.
- **Generation:** extractive. It ranks sentences from the retrieved chunks by token and phrase overlap and quotes the best ones with `[n]` citations. Account answers use templates. It cannot hallucinate, which is the safe failure mode in banking.

### Security and compliance in the AI path
| Risk | Mitigation |
|---|---|
| Customer PII sent to third-party LLM | Regex redaction before embedding, generation and logging; the account summary is masked by the API |
| Assistant over-privileged | AI service has no banking-table queries; it calls the API **with the user's token** |
| Prompt injection via uploaded docs | Tagged `<policy_context>` / `<account_data>` blocks; system prompt says to treat them as data; only admins can upload |
| Hallucinated fees/limits | "Answer only from context" rule, citations, min-score filter; local provider is extractive |
| Lack of traceability | `ai_audit_log` row per answer (fail closed); request IDs across services |
| Cost / abuse | Per-user rate limit on `/ai/chat`, history capped at 6 turns, question length capped |

## Frontend

- **Redux Toolkit**: `auth` slice (session), `assistant` slice (conversation, survives navigation), and the RTK Query `api` slice.
- **RTK Query** tags: `createTransfer` invalidates `Account`, `Transactions`, `Transfers` and `Insights`, so every screen refreshes without manual refetching.
- **Listener middleware** handles side effects of auth actions (persist or clear the session, reset the cache, clear the chat), which keeps reducers pure.
- **Context API** is used for toasts, which are UI-only state that doesn't belong in the global store.
- A global 401 handler in the base query logs the user out when the token expires.
- Pages are lazy-loaded (`React.lazy`), so the login screen ships a minimal bundle.

## Data model

```mermaid
erDiagram
  users ||--o{ accounts : owns
  accounts ||--o{ transactions : "ledger"
  users ||--o{ transfers : initiates
  transfers ||--|{ transactions : "debit + credit"
  kb_documents ||--o{ kb_chunks : "split into"
  users ||--o{ ai_audit_log : asks
```

See `db/init/01-schema.sql` for constraints (non-negative balances, `UNIQUE(user_id, idempotency_key)`, check constraints on enums).
