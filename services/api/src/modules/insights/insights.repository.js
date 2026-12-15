/**
 * Read-only analytics queries over the ledger. Internal transfers, opening
 * balances and interest are excluded so the numbers reflect real spending/income.
 */

const EXCLUDED_SPEND = `('transfer', 'opening')`;
const EXCLUDED_INCOME = `('transfer', 'opening')`;

export const insightsRepository = {
  async spendingByCategory(executor, userId, days) {
    const { rows } = await executor.query(
      `SELECT t.category, SUM(t.amount_minor) AS total, COUNT(*)::int AS count
       FROM transactions t JOIN accounts a ON a.id = t.account_id
       WHERE a.user_id = $1 AND t.direction = 'debit'
         AND t.category NOT IN ${EXCLUDED_SPEND}
         AND t.created_at >= now() - make_interval(days => $2)
       GROUP BY t.category ORDER BY total DESC`,
      [userId, days],
    );
    return rows.map((r) => ({ category: r.category, totalMinor: Number(r.total), count: r.count }));
  },

  async totals(executor, userId, days) {
    const { rows } = await executor.query(
      `SELECT
         COALESCE(SUM(t.amount_minor) FILTER (
           WHERE t.direction = 'debit' AND t.category NOT IN ${EXCLUDED_SPEND}), 0) AS spent,
         COALESCE(SUM(t.amount_minor) FILTER (
           WHERE t.direction = 'credit' AND t.category NOT IN ${EXCLUDED_INCOME}), 0) AS income
       FROM transactions t JOIN accounts a ON a.id = t.account_id
       WHERE a.user_id = $1 AND t.created_at >= now() - make_interval(days => $2)`,
      [userId, days],
    );
    return { spentMinor: Number(rows[0].spent), incomeMinor: Number(rows[0].income) };
  },

  async topMerchants(executor, userId, days, limit = 5) {
    const { rows } = await executor.query(
      `SELECT t.counterparty AS merchant, SUM(t.amount_minor) AS total, COUNT(*)::int AS count
       FROM transactions t JOIN accounts a ON a.id = t.account_id
       WHERE a.user_id = $1 AND t.direction = 'debit' AND t.counterparty IS NOT NULL
         AND t.category NOT IN ${EXCLUDED_SPEND}
         AND t.created_at >= now() - make_interval(days => $2)
       GROUP BY t.counterparty ORDER BY total DESC LIMIT $3`,
      [userId, days, limit],
    );
    return rows.map((r) => ({ merchant: r.merchant, totalMinor: Number(r.total), count: r.count }));
  },

  async recentTransactions(executor, userId, limit = 5) {
    const { rows } = await executor.query(
      `SELECT t.created_at, t.direction, t.amount_minor, t.category, t.description
       FROM transactions t JOIN accounts a ON a.id = t.account_id
       WHERE a.user_id = $1 ORDER BY t.created_at DESC LIMIT $2`,
      [userId, limit],
    );
    return rows.map((r) => ({
      createdAt: r.created_at,
      direction: r.direction,
      amountMinor: Number(r.amount_minor),
      category: r.category,
      description: r.description,
    }));
  },

  async accountBalances(executor, userId) {
    const { rows } = await executor.query(
      `SELECT account_number, type, currency, balance_minor
       FROM accounts WHERE user_id = $1 ORDER BY type`,
      [userId],
    );
    return rows.map((r) => ({
      accountNumber: r.account_number,
      type: r.type,
      currency: r.currency,
      balanceMinor: Number(r.balance_minor),
    }));
  },
};
