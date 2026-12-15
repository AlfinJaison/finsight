import { NotFoundError } from '../../lib/errors.js';
import { fromMinorUnits } from '../../lib/money.js';

/** API representation of an account: decimal string for display + minor units for math. */
export function toAccountDto(account) {
  return {
    id: account.id,
    accountNumber: account.accountNumber,
    type: account.type,
    currency: account.currency,
    balance: fromMinorUnits(account.balanceMinor),
    balanceMinor: account.balanceMinor,
    createdAt: account.createdAt,
  };
}

export function toTransactionDto(tx) {
  return {
    id: tx.id,
    accountId: tx.accountId,
    transferId: tx.transferId,
    direction: tx.direction,
    amount: fromMinorUnits(tx.amountMinor),
    balanceAfter: fromMinorUnits(tx.balanceAfterMinor),
    category: tx.category,
    description: tx.description,
    counterparty: tx.counterparty,
    createdAt: tx.createdAt,
  };
}

/**
 * @param {{ db: object, repo: typeof import('./accounts.repository.js').accountsRepository }} deps
 */
export function createAccountsService({ db, repo }) {
  /**
   * Load an account and verify ownership. Returns 404 (not 403) for other
   * users' accounts so account IDs cannot be probed.
   */
  async function getOwnedAccount(userId, accountId) {
    const account = await repo.findById(db, accountId);
    if (!account || account.userId !== userId) {
      throw new NotFoundError('Account not found');
    }
    return account;
  }

  return {
    async listAccounts(userId) {
      const accounts = await repo.listByUser(db, userId);
      return accounts.map(toAccountDto);
    },

    async getAccount(userId, accountId) {
      return toAccountDto(await getOwnedAccount(userId, accountId));
    },

    async listTransactions(userId, accountId, { page, pageSize, category, direction, search }) {
      await getOwnedAccount(userId, accountId);
      const { items, total } = await repo.listTransactions(db, accountId, {
        limit: pageSize,
        offset: (page - 1) * pageSize,
        category,
        direction,
        search,
      });
      return {
        items: items.map(toTransactionDto),
        page,
        pageSize,
        total,
        totalPages: Math.max(1, Math.ceil(total / pageSize)),
      };
    },

    async listCategories(userId, accountId) {
      await getOwnedAccount(userId, accountId);
      return repo.listCategories(db, accountId);
    },
  };
}
