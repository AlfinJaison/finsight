# API reference

Base URL through the gateway: `http://localhost:8080`. All endpoints except login, register and health checks require `Authorization: Bearer <token>`.

Errors share one shape:

```json
{ "error": { "code": "INSUFFICIENT_FUNDS", "message": "Insufficient funds", "details": { "available": "12.00" }, "requestId": "..." } }
```

| Status | Typical codes |
|---|---|
| 400 | `VALIDATION_ERROR` (with `details[]` of `{ field, message }`), `INVALID_JSON` |
| 401 | `UNAUTHORIZED` |
| 403 | `FORBIDDEN` |
| 404 | `NOT_FOUND` |
| 409 | `EMAIL_TAKEN`, `IDEMPOTENCY_KEY_REUSED` |
| 422 | `INSUFFICIENT_FUNDS`, `DAILY_LIMIT_EXCEEDED`, `SAME_ACCOUNT`, `CURRENCY_MISMATCH` |
| 429 | `RATE_LIMITED` |
| 502 | `AI_PROVIDER_UNAVAILABLE`, `AI_PROVIDER_ERROR` |

Amounts are **decimal strings** with two decimals (`"125.50"`). Some responses also include `*Minor` integer fields.

---

## Banking API (`/api`)

### Auth
| Method | Path | Body | Response |
|---|---|---|---|
| POST | `/api/auth/login` | `{ email, password }` | `{ token, user }` |
| POST | `/api/auth/register` | `{ email, password, fullName }` | `201 { token, user }` (opens a current account with AED 1,000) |
| GET | `/api/auth/me` | | `{ user }` |

### Accounts
| Method | Path | Query | Response |
|---|---|---|---|
| GET | `/api/accounts` | | `{ items: Account[] }` |
| GET | `/api/accounts/:accountId` | | `Account` |
| GET | `/api/accounts/:accountId/transactions` | `page=1`, `pageSize=20` (max 100), `category`, `direction=debit\|credit`, `search` | `{ items, page, pageSize, total, totalPages }` |
| GET | `/api/accounts/:accountId/categories` | | `{ items: string[] }` |

### Transfers
```http
POST /api/transfers
Idempotency-Key: 6f1c0e0a8b7d4c3e9f2a1b0c9d8e7f6a
Content-Type: application/json

{ "fromAccountId": "uuid", "toAccountNumber": "AE460260001015333443301", "amount": "250.00", "description": "Dinner" }
```
- `201`: transfer created. `200` + header `Idempotent-Replayed: true`: same key and payload were already processed.
- `GET /api/transfers?limit=20` lists your recent transfers.

### Insights
`GET /api/insights/summary?days=30` (1 to 365) returns:
```json
{
  "periodDays": 30, "currency": "AED", "totalBalance": "107403.10",
  "accounts": [{ "accountNumber": "****3456", "type": "current", "balance": "21507.47" }],
  "totals": { "spent": "27928.84", "income": "28799.59", "net": "870.75" },
  "byCategory": [{ "category": "rent", "total": "8500.00", "count": 1, "share": 30.4 }],
  "topMerchants": [{ "merchant": "IKEA", "total": "2400.10", "count": 3 }],
  "recentTransactions": [{ "date": "...", "direction": "debit", "amount": "54.20", "category": "dining", "description": "..." }]
}
```

---

## AI service (`/ai`)

### Chat
```http
POST /ai/chat
{ "question": "How much did I spend on dining in the last 14 days?",
  "history": [{ "role": "user", "content": "..." }, { "role": "assistant", "content": "..." }] }
```
Response:
```json
{
  "id": "audit-log-uuid",
  "answer": "In the last 14 days you spent AED 350.25 on dining across 7 transactions (17.5% of your spending).",
  "sources": [{ "ref": 1, "title": "Fees and Charges", "heading": "Fees and Charges > Card fees", "score": 0.31, "snippet": "..." }],
  "usedAccountData": true,
  "redactions": {},
  "intent": { "topics": ["spending"], "days": 14, "category": "dining" },
  "provider": "local", "model": "extractive-v1", "latencyMs": 38
}
```
Limited to 20 requests per minute per user. `GET /ai/history?limit=20` returns your audited past answers.

### Knowledge base
| Method | Path | Role | Notes |
|---|---|---|---|
| GET | `/ai/status` | any | provider, models, document/chunk counts |
| GET | `/ai/documents` | admin | documents with chunk counts for the active model |
| POST | `/ai/documents` | admin | `{ title, content, source? }`. `201` when created, `200` if the identical content already exists |
| DELETE | `/ai/documents/:id` | admin | `204` |
| POST | `/ai/reindex` | admin | embeds documents missing vectors for the active model |

### Health
`GET /health` (liveness) and `GET /health/ready` (checks the DB) exist on both services. nginx exposes `GET /healthz`.
