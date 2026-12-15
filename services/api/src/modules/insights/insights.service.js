import { fromMinorUnits, maskAccountNumber } from '../../lib/money.js';

/**
 * Spending summary for a user. Also consumed by the AI service as grounding
 * context, which is why account numbers are masked here: full numbers never
 * leave the core banking API.
 *
 * @param {{ db: object, repo: typeof import('./insights.repository.js').insightsRepository }} deps
 */
export function createInsightsService({ db, repo }) {
  return {
    async getSummary(userId, days) {
      const [accounts, totals, byCategory, topMerchants, recent] = await Promise.all([
        repo.accountBalances(db, userId),
        repo.totals(db, userId, days),
        repo.spendingByCategory(db, userId, days),
        repo.topMerchants(db, userId, days),
        repo.recentTransactions(db, userId),
      ]);

      const currency = accounts[0]?.currency ?? 'AED';
      const totalBalanceMinor = accounts.reduce((sum, a) => sum + a.balanceMinor, 0);

      return {
        periodDays: days,
        currency,
        totalBalance: fromMinorUnits(totalBalanceMinor),
        accounts: accounts.map((a) => ({
          accountNumber: maskAccountNumber(a.accountNumber),
          type: a.type,
          currency: a.currency,
          balance: fromMinorUnits(a.balanceMinor),
        })),
        totals: {
          spent: fromMinorUnits(totals.spentMinor),
          income: fromMinorUnits(totals.incomeMinor),
          net: fromMinorUnits(totals.incomeMinor - totals.spentMinor),
        },
        byCategory: byCategory.map((c) => ({
          category: c.category,
          total: fromMinorUnits(c.totalMinor),
          count: c.count,
          share: totals.spentMinor ? Math.round((c.totalMinor / totals.spentMinor) * 1000) / 10 : 0,
        })),
        topMerchants: topMerchants.map((m) => ({
          merchant: m.merchant,
          total: fromMinorUnits(m.totalMinor),
          count: m.count,
        })),
        recentTransactions: recent.map((t) => ({
          date: t.createdAt,
          direction: t.direction,
          amount: fromMinorUnits(t.amountMinor),
          category: t.category,
          description: t.description,
        })),
      };
    },
  };
}
