import { BusinessRuleError, ConflictError, NotFoundError } from '../../lib/errors.js';
import { fromMinorUnits, maskAccountNumber } from '../../lib/money.js';

export function toTransferDto(transfer) {
  return {
    id: transfer.id,
    fromAccountId: transfer.fromAccountId,
    toAccountNumber: maskAccountNumber(transfer.toAccountNumber),
    amount: fromMinorUnits(transfer.amountMinor),
    currency: transfer.currency,
    description: transfer.description,
    status: transfer.status,
    createdAt: transfer.createdAt,
  };
}

const UNIQUE_VIOLATION = '23505';

/**
 * Money movement between two accounts.
 *
 * Guarantees:
 *  - Atomic: debit, credit, both ledger rows and the transfer record commit together.
 *  - Idempotent: the same (user, Idempotency-Key) never moves money twice.
 *  - Consistent under concurrency: per-user advisory lock + row locks on both accounts.
 *
 * @param {{ db: object, repo: typeof import('./transfers.repository.js').transfersRepository,
 *           config: { dailyTransferLimitMinor: number } }} deps
 */
export function createTransfersService({ db, repo, config }) {
  /** Replaying a key is only valid for the *same* request. */
  function assertSameRequest(existing, { fromAccountId, amountMinor }) {
    if (existing.fromAccountId !== fromAccountId || existing.amountMinor !== amountMinor) {
      throw new ConflictError(
        'Idempotency-Key was already used for a different transfer',
        'IDEMPOTENCY_KEY_REUSED',
      );
    }
  }

  async function executeTransfer(userId, request) {
    const { fromAccountId, toAccountNumber, amountMinor, description, idempotencyKey } = request;

    return db.transaction(async (client) => {
      await repo.lockUser(client, userId);

      const existing = await repo.findByIdempotencyKey(client, userId, idempotencyKey);
      if (existing) {
        assertSameRequest(existing, request);
        return { transfer: existing, replayed: true };
      }

      const toAccountId = await repo.findAccountIdByNumber(client, toAccountNumber);
      if (!toAccountId) throw new NotFoundError('Beneficiary account not found');
      if (toAccountId === fromAccountId) {
        throw new BusinessRuleError('SAME_ACCOUNT', 'Cannot transfer to the same account');
      }

      const locked = await repo.lockAccounts(client, [fromAccountId, toAccountId]);
      const from = locked.find((a) => a.id === fromAccountId);
      const to = locked.find((a) => a.id === toAccountId);

      if (!from || from.userId !== userId) throw new NotFoundError('Source account not found');
      if (from.currency !== to.currency) {
        throw new BusinessRuleError('CURRENCY_MISMATCH', 'Cross-currency transfers are not supported');
      }
      if (from.balanceMinor < amountMinor) {
        throw new BusinessRuleError('INSUFFICIENT_FUNDS', 'Insufficient funds', {
          available: fromMinorUnits(from.balanceMinor),
        });
      }

      const sentToday = await repo.sumOutgoingToday(client, userId);
      if (sentToday + amountMinor > config.dailyTransferLimitMinor) {
        throw new BusinessRuleError('DAILY_LIMIT_EXCEEDED', 'Daily transfer limit exceeded', {
          limit: fromMinorUnits(config.dailyTransferLimitMinor),
          remaining: fromMinorUnits(Math.max(0, config.dailyTransferLimitMinor - sentToday)),
        });
      }

      const transfer = await repo.insertTransfer(client, {
        userId,
        idempotencyKey,
        fromAccountId,
        toAccountId,
        toAccountNumber: to.accountNumber,
        amountMinor,
        currency: from.currency,
        description: description ?? null,
      });

      const fromBalance = from.balanceMinor - amountMinor;
      const toBalance = to.balanceMinor + amountMinor;
      await repo.updateBalance(client, from.id, fromBalance);
      await repo.updateBalance(client, to.id, toBalance);

      await repo.insertLedgerEntry(client, {
        accountId: from.id,
        transferId: transfer.id,
        direction: 'debit',
        amountMinor,
        balanceAfterMinor: fromBalance,
        description: description || `Transfer to ${maskAccountNumber(to.accountNumber)}`,
        counterparty: maskAccountNumber(to.accountNumber),
      });
      await repo.insertLedgerEntry(client, {
        accountId: to.id,
        transferId: transfer.id,
        direction: 'credit',
        amountMinor,
        balanceAfterMinor: toBalance,
        description: description || `Transfer from ${maskAccountNumber(from.accountNumber)}`,
        counterparty: maskAccountNumber(from.accountNumber),
      });

      return { transfer, replayed: false };
    });
  }

  return {
    /**
     * @param {string} userId
     * @param {{ fromAccountId: string, toAccountNumber: string, amountMinor: number,
     *           description?: string, idempotencyKey: string }} request
     * @returns {Promise<{ transfer: object, replayed: boolean }>}
     */
    async createTransfer(userId, request) {
      try {
        const result = await executeTransfer(userId, request);
        return { transfer: toTransferDto(result.transfer), replayed: result.replayed };
      } catch (err) {
        // A concurrent request with the same key won the race: return its result.
        if (err.code === UNIQUE_VIOLATION && err.constraint === 'transfers_idempotency_uq') {
          const existing = await repo.findByIdempotencyKey(db, userId, request.idempotencyKey);
          assertSameRequest(existing, request);
          return { transfer: toTransferDto(existing), replayed: true };
        }
        throw err;
      }
    },

    async listTransfers(userId, limit = 20) {
      const transfers = await repo.listByUser(db, userId, limit);
      return transfers.map(toTransferDto);
    },
  };
}
