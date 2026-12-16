# FinSight: AI-Assisted Digital Banking (PERN + RAG)

FinSight is a full-stack banking app with an AI assistant. Customers can view accounts, browse transactions, make transfers and get spending insights. They can also ask the assistant questions such as:

- *"What does an international ATM withdrawal cost?"* The answer comes from bank policy documents, with citations (RAG).
- *"How much did I spend on dining in the last 30 days?"* The answer uses the customer's **own** account data, fetched with their own permissions.

It is built as a portfolio project for a **Node.js / Full-Stack Engineer (Banking, AI)** role and covers React and Redux, Node.js/Express microservices, PostgreSQL and pgvector, RAG/LLM integration, Docker, CI/CD and unit testing.

[![CI](https://github.com/AlfinJaison/finsight/actions/workflows/ci.yml/badge.svg)](https://github.com/AlfinJaison/finsight/actions/workflows/ci.yml) ![stack](https://img.shields.io/badge/stack-PERN-0f766e) ![ai](https://img.shields.io/badge/AI-RAG%20%7C%20pgvector%20%7C%20OpenAI%20%7C%20Ollama-0b1f2a) ![node](https://img.shields.io/badge/node-22-339933)

![FinSight demo: sign in, dashboard, a transfer, AI assistant answers with citations and account data, admin knowledge base](docs/media/finsight-demo.gif)

*Demo, sped up 1.4×. [Watch the full-speed video](docs/media/finsight-demo.mp4).*

---

## Quick start (one command)

Requirements: **Docker** with Docker Compose v2. Nothing else is needed: no Node, no API key, no model download.

```bash
docker compose up --build
```

Open **http://localhost:8080** and sign in:

| User | Email | Password | Role |
|---|---|---|---|
| Alice Rahman | `alice@finsight.dev` | `Password123!` | admin (can manage the knowledge base) |
| Bob Mathews | `bob@finsight.dev` | `Password123!` | customer |

The database is created and seeded automatically with 90 days of realistic transactions. Policy documents in `knowledge-base/` are chunked, embedded and indexed when the AI service starts.

Check everything end to end (in a second terminal):

```bash
./scripts/smoke-test.sh      # or: make smoke
```

Stop with `docker compose down`, or `docker compose down -v` to wipe the data and re-seed.

> Port 8080 or 5433 already in use? Copy `.env.example` to `.env` and change `WEB_PORT` / `DB_PORT`.

---

## Choosing an AI provider

The assistant runs on a pluggable provider set by **one variable**, `AI_PROVIDER`:

| Provider | Setup | Embeddings | Answers | Best for |
|---|---|---|---|---|
| `local` *(default)* | none | Feature-hashing vectors (512-d) | Extractive: quotes the relevant policy sentences + templated account summaries | Running instantly, CI, offline demos |
| `openai` | `OPENAI_API_KEY` | `text-embedding-3-small` | `gpt-4o-mini` | Best answer quality |
| `ollama` | `--profile ollama` | `nomic-embed-text` | `llama3.2` | Fully self-hosted. No data leaves the machine, which suits banks |

```bash
# OpenAI (or any OpenAI-compatible endpoint via OPENAI_BASE_URL: Azure gateway, LM Studio, vLLM...)
AI_PROVIDER=openai OPENAI_API_KEY=sk-... docker compose up --build

# Ollama: starts Ollama and pulls the models (~2.5 GB on first run)
AI_PROVIDER=ollama docker compose --profile ollama up --build
```

Switching providers needs no migration. Each chunk stores the model that embedded it, and on startup the AI service re-embeds any document that is missing vectors for the active model.

---

## Features

**Banking (API service)**
- JWT authentication, bcrypt hashing, timing-safe login, registration with a welcome credit
- Accounts with paginated, filterable, searchable transaction history
- **Transfers built like a bank would build them:**
  - money stored as integer minor units (no floating-point errors)
  - a single DB transaction writes the debit, the credit, two ledger rows and the transfer record
  - `Idempotency-Key` header: retries never move money twice, and reusing a key for a different payload returns `409`
  - per-user advisory lock plus row locks taken in id order prevent race conditions and deadlocks
  - balance, currency and **daily-limit** rules
- Spending insights: by category, top merchants, income vs spend, recent activity

**AI (AI service)**
- **RAG pipeline:** structure-aware Markdown chunking → embeddings → **pgvector** cosine search → grounded prompt → LLM → cited answer
- **Account-aware answers:** intent detection decides when to fetch the user's summary from the banking API, *using the user's own token*
- **PII redaction:** IBANs, card numbers, Emirates IDs, emails and phone numbers are removed before embedding, LLM calls and logging
- **Prompt-injection mitigation:** retrieved text is wrapped in tagged blocks and the model is told to treat it as data
- **Audit log** of every answer (redacted question, sources, model, latency), fail-closed
- Knowledge-base admin: upload Markdown/text, de-duplication by content hash, delete, re-index

**Frontend (React)**
- Redux Toolkit + **RTK Query** (caching and tag invalidation, so balances refresh after a transfer)
- **Context API** for toast notifications, listener middleware for session side effects
- Route-level code splitting, responsive layout, accessible components
- Chat UI with expandable citations and badges for "used your account data" and "redacted"

**Engineering**
- Microservices: `api` (core banking) and `ai` (RAG) behind an nginx gateway
- Layered modules (routes → service → repository) with a composition root and dependency injection
- zod validation for env vars and requests, a central error handler, structured logging (pino) with secret redaction, request IDs, helmet, rate limiting, health/readiness probes, graceful shutdown
- **Tests:** Node's built-in test runner (backend) and Vitest + Testing Library (frontend)
- **CI:** GitHub Actions runs unit tests for every package, builds all images, starts the stack and runs the smoke test

---

## Architecture

```mermaid
flowchart LR
  Browser -->|:8080| Web[web<br/>nginx + React SPA]
  Web -->|/api/*| API[api<br/>Express]
  Web -->|/ai/*| AI[ai<br/>Express]
  AI -->|GET /api/insights/summary<br/>with the user's JWT| API
  API --> DB[(PostgreSQL 16<br/>+ pgvector)]
  AI --> DB
  AI -.->|optional| LLM[OpenAI / Ollama]
```

See **[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)** for the request flows, the RAG pipeline, the data model and the design decisions. See **[docs/API.md](docs/API.md)** for the endpoint reference.

### Repository layout

```
.
├── docker-compose.yml        # whole stack: db, api, ai, web (+ optional ollama)
├── db/init/                  # schema + seed, run automatically on first start
├── knowledge-base/           # Markdown policies indexed for RAG
├── services/
│   ├── api/                  # core banking microservice
│   │   ├── src/modules/{auth,accounts,transfers,insights}/   # routes → service → repository
│   │   └── test/
│   └── ai/                   # RAG / assistant microservice
│       ├── src/rag/          # chunker, redaction, intent, prompt (pure functions)
│       ├── src/providers/    # local | openai | ollama behind one interface
│       ├── src/modules/{knowledge,assistant}/
│       └── test/
├── web/                      # React 18 + Redux Toolkit + Vite, served by nginx
├── scripts/smoke-test.sh     # end-to-end checks
└── .github/workflows/ci.yml
```

---

## Local development (without Docker for the Node services)

```bash
docker compose up -d db                      # only Postgres (exposed on localhost:5433)
make install                                 # npm install in all three packages

# terminal 1: API
cd services/api
DATABASE_URL=postgres://finsight:finsight@localhost:5433/finsight \
JWT_SECRET=local-dev-secret-change-me-at-least-32-chars npm run dev

# terminal 2: AI service
cd services/ai
DATABASE_URL=postgres://finsight:finsight@localhost:5433/finsight \
JWT_SECRET=local-dev-secret-change-me-at-least-32-chars \
BANKING_API_URL=http://localhost:4000 KNOWLEDGE_BASE_DIR=../../knowledge-base npm run dev

# terminal 3: frontend with hot reload on http://localhost:5173 (proxies /api and /ai)
cd web && npm run dev
```

## Tests

```bash
make test            # all packages
cd services/api && npm test
cd services/ai  && npm test
cd web          && npm test
```

Highlights:
- `services/api/test/transfers.service.test.js`: idempotent replay, key reuse, insufficient funds with rollback, daily limit, ownership, currency rules
- `services/ai/test/ragPipeline.test.js`: indexes the **real** knowledge base and checks that each question is answered from the correct policy section, that off-topic questions are declined, and that PII is redacted before the audit log
- `services/api/test/app.http.test.js`: auth, validation, amount parsing and error mapping over HTTP

## Configuration

All settings are environment variables, validated at startup (the services refuse to boot with invalid config). See [`.env.example`](.env.example) for the full list with explanations.

## Production notes

This is a demo, so some shortcuts are deliberate. Before real use:
- Replace the default `JWT_SECRET`, move to asymmetric JWTs (RS256) or an identity provider, and store sessions in httpOnly cookies instead of `sessionStorage`
- Give each service its own database user, limited to its own tables
- Add an HNSW index on `kb_chunks.embedding` per model dimension when the knowledge base grows
- TLS termination, secrets manager, centralized logs and metrics

---

*FinSight Bank is fictional. All policies, fees and people are sample data.*
