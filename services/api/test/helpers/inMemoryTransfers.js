import { randomUUID } from 'node:crypto';

/**
 * In-memory stand-ins for the database and transfers repository.
 * They implement the same contract as the real ones, including rollback,
 * so the service's business rules can be tested in isolation.
 */
export function createInMemoryBank(accounts) {
  const state = {
    accounts: new Map(accounts.map((a) => [a.id, { ...a }])),
    transfers: [],
    ledger: [],
  };

  const snapshot = () => ({
    accounts: new Map([...state.accounts].map(([k, v]) => [k, { ...v }])),
    transfers: [...state.transfers],
    ledger: [...state.ledger],
  });

  const db = {
    async transaction(work) {
      const before = snapshot();
      try {
        return await work({});
      } catch (err) {
        Object.assign(state, before); // rollback
        throw err;
      }
    },
  };

  const repo = {
    async lockUser() {},
    async findByIdempotencyKey(_ex, userId, key) {
      return state.transfers.find((t) => t.userId === userId && t.idempotencyKey === key) ?? null;
    },
    async findAccountIdByNumber(_ex, number) {
      return [...state.accounts.values()].find((a) => a.accountNumber === number)?.id ?? null;
    },
    async lockAccounts(_ex, ids) {
      return ids.filter((id) => state.accounts.has(id)).map((id) => ({ ...state.accounts.get(id) }));
    },
    async sumOutgoingToday(_ex, userId) {
      return state.transfers.filter((t) => t.userId === userId).reduce((s, t) => s + t.amountMinor, 0);
    },
    async insertTransfer(_ex, t) {
      const row = { ...t, id: randomUUID(), status: 'completed', createdAt: new Date() };
      state.transfers.push(row);
      return row;
    },
    async updateBalance(_ex, id, balanceMinor) {
      state.accounts.get(id).balanceMinor = balanceMinor;
    },
    async insertLedgerEntry(_ex, entry) {
      state.ledger.push(entry);
    },
    async listByUser(_ex, userId) {
      return state.transfers.filter((t) => t.userId === userId);
    },
  };

  return { db, repo, state };
}
