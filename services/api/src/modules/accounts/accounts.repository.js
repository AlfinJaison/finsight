/** Data access for accounts and their ledger. */

function mapAccount(row) {
  if (!row) return null;
  return {
    id: row.id,
    userId: row.user_id,
    accountNumber: row.account_number,
    type: row.type,
    currency: row.currency,
    balanceMinor: Number(row.balance_minor),
    createdAt: row.created_at,
  };
}

export function mapTransaction(row) {
  return {
    id: row.id,
    accountId: row.account_id,
    transferId: row.transfer_id,
    direction: row.direction,
    amountMinor: Number(row.amount_minor),
    balanceAfterMinor: Number(row.balance_after_minor),
    category: row.category,
    description: row.description,
    counterparty: row.counterparty,
    createdAt: row.created_at,
  };
}

export const accountsRepository = {
  async listByUser(executor, userId) {
    const { rows } = await executor.query(
      `SELECT * FROM accounts WHERE user_id = $1 ORDER BY type, created_at`,
      [userId],
    );
    return rows.map(mapAccount);
  },

  async findById(executor, accountId) {
    const { rows } = await executor.query(`SELECT * FROM accounts WHERE id = $1`, [accountId]);
    return mapAccount(rows[0]);
  },

  /**
   * Page through an account's ledger, newest first, with optional filters.
   * @returns {Promise<{ items: object[], total: number }>}
   */
  async listTransactions(executor, accountId, { limit, offset, category, direction, search }) {
    const conditions = ['account_id = $1'];
    const params = [accountId];

    if (category) {
      params.push(category);
      conditions.push(`category = $${params.length}`);
    }
    if (direction) {
      params.push(direction);
      conditions.push(`direction = $${params.length}`);
    }
    if (search) {
      params.push(`%${search}%`);
      conditions.push(`(description ILIKE $${params.length} OR counterparty ILIKE $${params.length})`);
    }

    const where = conditions.join(' AND ');
    const countResult = await executor.query(
      `SELECT COUNT(*)::int AS total FROM transactions WHERE ${where}`,
      params,
    );

    const { rows } = await executor.query(
      `SELECT * FROM transactions WHERE ${where}
       ORDER BY created_at DESC, id
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, limit, offset],
    );

    return { items: rows.map(mapTransaction), total: countResult.rows[0].total };
  },

  async listCategories(executor, accountId) {
    const { rows } = await executor.query(
      `SELECT DISTINCT category FROM transactions WHERE account_id = $1 ORDER BY category`,
      [accountId],
    );
    return rows.map((r) => r.category);
  },
};
