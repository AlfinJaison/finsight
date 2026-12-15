import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import pino from 'pino';
import { createApp } from '../src/app.js';
import { NotFoundError } from '../src/lib/errors.js';

/**
 * HTTP-level tests: routing, auth, validation and error mapping.
 * Services are stubbed, so no database is required.
 */
const config = {
  env: 'test',
  jwt: { secret: 'test-secret-that-is-at-least-32-characters', expiresIn: '1h' },
  corsOrigin: true,
};

const ACCOUNT_ID = '7b0f7f43-5d0e-4c8e-8a51-0f3e6c1f0a11';
const calls = [];

const services = {
  healthCheck: async () => {},
  authService: {
    login: async () => ({ token: 't', user: { id: 'u1' } }),
    register: async () => ({ token: 't', user: { id: 'u1' } }),
    getProfile: async (id) => ({ id }),
  },
  accountsService: {
    listAccounts: async () => [{ id: ACCOUNT_ID, balance: '10.00' }],
    getAccount: async (_userId, id) => {
      if (id !== ACCOUNT_ID) throw new NotFoundError('Account not found');
      return { id };
    },
    listTransactions: async (_u, _a, query) => ({ items: [], ...query, total: 0 }),
    listCategories: async () => [],
  },
  transfersService: {
    createTransfer: async (userId, request) => {
      calls.push({ userId, request });
      return { transfer: { id: 'tr1', amount: '12.50' }, replayed: false };
    },
    listTransfers: async () => [],
  },
  insightsService: { getSummary: async (_u, days) => ({ periodDays: days }) },
};

const token = jwt.sign({ email: 'a@b.c', name: 'A', role: 'customer' }, config.jwt.secret, {
  subject: 'user-1',
});

let server;
let baseUrl;

before(async () => {
  const app = createApp({ config, logger: pino({ level: 'silent' }), services });
  await new Promise((resolve) => {
    server = app.listen(0, resolve);
  });
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(() => server.close());

const request = (path, { method = 'GET', body, headers = {}, auth = true } = {}) =>
  fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      'content-type': 'application/json',
      ...(auth ? { authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

describe('API HTTP layer', () => {
  it('exposes an unauthenticated health endpoint', async () => {
    const res = await request('/health', { auth: false });
    assert.equal(res.status, 200);
    assert.equal((await res.json()).status, 'ok');
  });

  it('rejects requests without a valid token', async () => {
    const res = await request('/api/accounts', { auth: false });
    assert.equal(res.status, 401);
    assert.equal((await res.json()).error.code, 'UNAUTHORIZED');

    const bad = await request('/api/accounts', { headers: { authorization: 'Bearer nope' } });
    assert.equal(bad.status, 401);
  });

  it('returns accounts for an authenticated user', async () => {
    const res = await request('/api/accounts');
    assert.equal(res.status, 200);
    assert.equal((await res.json()).items.length, 1);
  });

  it('validates path params and maps NotFoundError to 404', async () => {
    assert.equal((await request('/api/accounts/not-a-uuid')).status, 400);
    const res = await request('/api/accounts/00000000-0000-4000-8000-000000000000');
    assert.equal(res.status, 404);
  });

  it('applies query defaults for pagination', async () => {
    const res = await request(`/api/accounts/${ACCOUNT_ID}/transactions`);
    const body = await res.json();
    assert.equal(body.page, 1);
    assert.equal(body.pageSize, 20);
  });

  it('requires an Idempotency-Key for transfers', async () => {
    const res = await request('/api/transfers', {
      method: 'POST',
      body: { fromAccountId: ACCOUNT_ID, toAccountNumber: 'AE460260001015333443301', amount: '12.50' },
    });
    assert.equal(res.status, 400);
    const { error } = await res.json();
    assert.ok(error.details.some((d) => d.field === 'headers.idempotency-key'));
  });

  it('converts the decimal amount to minor units before calling the service', async () => {
    const res = await request('/api/transfers', {
      method: 'POST',
      headers: { 'idempotency-key': 'abcdef123456' },
      body: { fromAccountId: ACCOUNT_ID, toAccountNumber: 'ae460260001015333443301', amount: '12.50' },
    });
    assert.equal(res.status, 201);
    const { request: sent } = calls.at(-1);
    assert.equal(sent.amountMinor, 1250);
    assert.equal(sent.toAccountNumber, 'AE460260001015333443301', 'normalized to upper case');
    assert.equal(sent.idempotencyKey, 'abcdef123456');
  });

  it('rejects invalid amounts', async () => {
    for (const amount of ['0', '-1', '1.999', 'ten']) {
      const res = await request('/api/transfers', {
        method: 'POST',
        headers: { 'idempotency-key': 'abcdef123456' },
        body: { fromAccountId: ACCOUNT_ID, toAccountNumber: 'AE460260001015333443301', amount },
      });
      assert.equal(res.status, 400, `amount "${amount}" should be rejected`);
    }
  });

  it('returns a JSON 400 for malformed JSON bodies', async () => {
    const res = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"email":',
    });
    assert.equal(res.status, 400);
    assert.equal((await res.json()).error.code, 'INVALID_JSON');
  });

  it('returns a JSON 404 for unknown routes', async () => {
    const res = await request('/api/nope');
    assert.equal(res.status, 404);
    assert.equal((await res.json()).error.code, 'NOT_FOUND');
  });
});
