import { beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createTransfersService } from '../src/modules/transfers/transfers.service.js';
import { BusinessRuleError, ConflictError, NotFoundError } from '../src/lib/errors.js';
import { createInMemoryBank } from './helpers/inMemoryTransfers.js';

const ALICE = 'user-alice';
const BOB = 'user-bob';

const ACCOUNTS = [
  { id: 'acc-alice', userId: ALICE, accountNumber: 'AE070331234567890123456', currency: 'AED', balanceMinor: 100_000 },
  { id: 'acc-bob', userId: BOB, accountNumber: 'AE460260001015333443301', currency: 'AED', balanceMinor: 5_000 },
  { id: 'acc-usd', userId: BOB, accountNumber: 'AE000000000000000000099', currency: 'USD', balanceMinor: 0 },
];

describe('transfersService.createTransfer', () => {
  let bank;
  let service;

  const request = (overrides = {}) => ({
    fromAccountId: 'acc-alice',
    toAccountNumber: 'AE460260001015333443301',
    amountMinor: 25_000,
    description: 'Dinner split',
    idempotencyKey: 'key-0001',
    ...overrides,
  });

  beforeEach(() => {
    bank = createInMemoryBank(ACCOUNTS);
    service = createTransfersService({
      db: bank.db,
      repo: bank.repo,
      config: { dailyTransferLimitMinor: 50_000 },
    });
  });

  it('moves money and writes a debit and a credit ledger entry', async () => {
    const result = await service.createTransfer(ALICE, request());

    assert.equal(result.replayed, false);
    assert.equal(result.transfer.amount, '250.00');
    assert.equal(result.transfer.toAccountNumber, '****3301', 'beneficiary is masked');
    assert.equal(bank.state.accounts.get('acc-alice').balanceMinor, 75_000);
    assert.equal(bank.state.accounts.get('acc-bob').balanceMinor, 30_000);

    const [debit, credit] = bank.state.ledger;
    assert.deepEqual(
      [debit.direction, debit.balanceAfterMinor, credit.direction, credit.balanceAfterMinor],
      ['debit', 75_000, 'credit', 30_000],
    );
  });

  it('is idempotent: replaying the same key does not move money twice', async () => {
    const first = await service.createTransfer(ALICE, request());
    const second = await service.createTransfer(ALICE, request());

    assert.equal(second.replayed, true);
    assert.equal(second.transfer.id, first.transfer.id);
    assert.equal(bank.state.accounts.get('acc-alice').balanceMinor, 75_000);
    assert.equal(bank.state.transfers.length, 1);
  });

  it('rejects reusing a key for a different amount', async () => {
    await service.createTransfer(ALICE, request());
    await assert.rejects(
      service.createTransfer(ALICE, request({ amountMinor: 1 })),
      (err) => err instanceof ConflictError && err.code === 'IDEMPOTENCY_KEY_REUSED',
    );
  });

  it('rejects insufficient funds and leaves balances untouched', async () => {
    await assert.rejects(
      service.createTransfer(BOB, request({ fromAccountId: 'acc-bob', toAccountNumber: 'AE070331234567890123456', amountMinor: 5_001 })),
      (err) => err instanceof BusinessRuleError && err.code === 'INSUFFICIENT_FUNDS',
    );
    assert.equal(bank.state.accounts.get('acc-bob').balanceMinor, 5_000);
    assert.equal(bank.state.ledger.length, 0);
  });

  it('enforces the daily transfer limit across transfers', async () => {
    await service.createTransfer(ALICE, request({ amountMinor: 40_000, idempotencyKey: 'key-a' }));
    await assert.rejects(
      service.createTransfer(ALICE, request({ amountMinor: 10_001, idempotencyKey: 'key-b' })),
      (err) => err.code === 'DAILY_LIMIT_EXCEEDED' && err.details.remaining === '100.00',
    );
  });

  it("does not allow sending from someone else's account", async () => {
    await assert.rejects(
      service.createTransfer(BOB, request({ idempotencyKey: 'key-steal' })),
      NotFoundError,
    );
    assert.equal(bank.state.accounts.get('acc-alice').balanceMinor, 100_000);
  });

  it('rejects unknown beneficiaries, same-account and cross-currency transfers', async () => {
    await assert.rejects(
      service.createTransfer(ALICE, request({ toAccountNumber: 'AE999999999999999999999' })),
      NotFoundError,
    );
    await assert.rejects(
      service.createTransfer(ALICE, request({ toAccountNumber: 'AE070331234567890123456' })),
      (err) => err.code === 'SAME_ACCOUNT',
    );
    await assert.rejects(
      service.createTransfer(ALICE, request({ toAccountNumber: 'AE000000000000000000099' })),
      (err) => err.code === 'CURRENCY_MISMATCH',
    );
  });
});
