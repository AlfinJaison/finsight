/** Data access for transfers. All write functions expect a transaction client. */

function mapTransfer(row) {
  if (!row) return null;
  return {
    id: row.id,
    userId: row.user_id,
    idempotencyKey: row.idempotency_key,
    fromAccountId: row.from_account_id,
    toAccountId: row.to_account_id,
    toAccountNumber: row.to_account_number,
    amountMinor: Number(row.amount_minor),
    currency: row.currency,
    description: row.description,
    status: row.status,
    createdAt: row.created_at,
  };
}

function mapLockedAccount(row) {
  return {
    id: row.id,
    userId: row.user_id,
    accountNumber: row.account_number,
    currency: row.currency,
    balanceMinor: Number(row.balance_minor),
  };
}

const TRANSFER_SELECT = `
  SELECT t.*, a.account_number AS to_account_number
  FROM transfers t JOIN accounts a ON a.id = t.to_account_id`;

export const transfersRepository = {
  /**
   * Serialize all transfers of one user for the rest of the DB transaction.
   * Prevents two parallel requests from both passing the daily-limit check.
   */
  async lockUser(client, userId) {
    await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [userId]);
  },

  async findByIdempotencyKey(executor, userId, idempotencyKey) {
    const { rows } = await executor.query(
      `${TRANSFER_SELECT} WHERE t.user_id = $1 AND t.idempotency_key = $2`,
      [userId, idempotencyKey],
    );
    return mapTransfer(rows[0]);
  },

  async findAccountIdByNumber(executor, accountNumber) {
    const { rows } = await executor.query(
      'SELECT id FROM accounts WHERE account_number = $1',
      [accountNumber],
    );
    return rows[0]?.id ?? null;
  },

  /**
   * Row-lock both accounts. Locking in a stable order (by id) means two
   * opposite transfers A->B and B->A can never deadlock.
   */
  async lockAccounts(client, accountIds) {
    const { rows } = await client.query(
      `SELECT id, user_id, account_number, currency, balance_minor
       FROM accounts WHERE id = ANY($1::uuid[]) ORDER BY id FOR UPDATE`,
      [accountIds],
    );
    return rows.map(mapLockedAccount);
  },

  async sumOutgoingToday(executor, userId) {
    const { rows } = await executor.query(
      `SELECT COALESCE(SUM(amount_minor), 0) AS total
       FROM transfers WHERE user_id = $1 AND created_at >= date_trunc('day', now())`,
      [userId],
    );
    return Number(rows[0].total);
  },

  async insertTransfer(client, t) {
    const { rows } = await client.query(
      `INSERT INTO transfers (user_id, idempotency_key, from_account_id, to_account_id,
                              amount_minor, currency, description)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
      [t.userId, t.idempotencyKey, t.fromAccountId, t.toAccountId, t.amountMinor, t.currency, t.description],
    );
    return mapTransfer({ ...rows[0], to_account_number: t.toAccountNumber });
  },

  async updateBalance(client, accountId, balanceMinor) {
    await client.query('UPDATE accounts SET balance_minor = $2 WHERE id = $1', [accountId, balanceMinor]);
  },

  async insertLedgerEntry(client, e) {
    await client.query(
      `INSERT INTO transactions (account_id, transfer_id, direction, amount_minor,
                                 balance_after_minor, category, description, counterparty)
       VALUES ($1, $2, $3, $4, $5, 'transfer', $6, $7)`,
      [e.accountId, e.transferId, e.direction, e.amountMinor, e.balanceAfterMinor, e.description, e.counterparty],
    );
  },

  async listByUser(executor, userId, limit) {
    const { rows } = await executor.query(
      `${TRANSFER_SELECT} WHERE t.user_id = $1 ORDER BY t.created_at DESC LIMIT $2`,
      [userId, limit],
    );
    return rows.map(mapTransfer);
  },
};
