#!/usr/bin/env sh
# End-to-end smoke test against a running stack (docker compose up).
# Usage: ./scripts/smoke-test.sh [base_url]     (default http://localhost:8080)
set -eu

BASE_URL="${1:-http://localhost:8080}"
pass() { printf '  \033[32m✓\033[0m %s\n' "$1"; }
fail() { printf '  \033[31m✗\033[0m %s\n' "$1"; exit 1; }

# Extract a JSON string field without requiring jq.
json_field() { sed -n "s/.*\"$1\":\"\([^\"]*\)\".*/\1/p" | head -n1; }

echo "FinSight smoke test -> $BASE_URL"

curl -fsS "$BASE_URL/healthz" >/dev/null && pass "web is up" || fail "web is not reachable"

TOKEN=$(curl -fsS -X POST "$BASE_URL/api/auth/login" \
  -H 'content-type: application/json' \
  -d '{"email":"alice@finsight.dev","password":"Password123!"}' | json_field token)
[ -n "$TOKEN" ] && pass "login as alice" || fail "login failed"
AUTH="authorization: Bearer $TOKEN"

ACCOUNTS=$(curl -fsS "$BASE_URL/api/accounts" -H "$AUTH")
FROM_ID=$(echo "$ACCOUNTS" | json_field id)
[ -n "$FROM_ID" ] && pass "list accounts" || fail "no accounts returned"

curl -fsS "$BASE_URL/api/insights/summary?days=30" -H "$AUTH" | grep -q '"byCategory"' \
  && pass "spending insights" || fail "insights failed"

KEY="smoke-$(date +%s)"
transfer() {
  curl -s -o /dev/null -w '%{http_code}' -X POST "$BASE_URL/api/transfers" \
    -H "$AUTH" -H 'content-type: application/json' -H "Idempotency-Key: $KEY" \
    -d "{\"fromAccountId\":\"$FROM_ID\",\"toAccountNumber\":\"AE460260001015333443301\",\"amount\":\"1.00\",\"description\":\"smoke test\"}"
}
[ "$(transfer)" = "201" ] && pass "transfer created (201)" || fail "transfer failed"
[ "$(transfer)" = "200" ] && pass "same Idempotency-Key replayed (200), no double spend" || fail "idempotency failed"

ANSWER=$(curl -fsS -X POST "$BASE_URL/ai/chat" -H "$AUTH" -H 'content-type: application/json' \
  -d '{"question":"What is the daily transfer limit?"}')
echo "$ANSWER" | grep -q '50,000' && pass "assistant answers from the knowledge base" \
  || fail "assistant answer missing expected fact: $ANSWER"

ANSWER=$(curl -fsS -X POST "$BASE_URL/ai/chat" -H "$AUTH" -H 'content-type: application/json' \
  -d '{"question":"How much did I spend on dining in the last 30 days?"}')
echo "$ANSWER" | grep -q '"usedAccountData":true' && pass "assistant uses account data for personal questions" \
  || fail "assistant did not use account data: $ANSWER"

[ "$(curl -s -o /dev/null -w '%{http_code}' "$BASE_URL/ai/documents" -H "$AUTH")" = "200" ] \
  && pass "admin can list knowledge-base documents" || fail "admin could not list documents"

BOB_TOKEN=$(curl -fsS -X POST "$BASE_URL/api/auth/login" \
  -H 'content-type: application/json' \
  -d '{"email":"bob@finsight.dev","password":"Password123!"}' | json_field token)
[ -n "$BOB_TOKEN" ] && pass "login as bob" || fail "bob login failed"
[ "$(curl -s -o /dev/null -w '%{http_code}' "$BASE_URL/ai/documents" -H "authorization: Bearer $BOB_TOKEN")" = "403" ] \
  && pass "customers cannot list knowledge-base documents (403)" || fail "customer was not blocked from the document list"

echo "All checks passed."
