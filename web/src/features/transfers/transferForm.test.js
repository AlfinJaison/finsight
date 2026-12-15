import { describe, expect, it } from 'vitest';
import { newIdempotencyKey, normalizeAccountNumber, validateTransferForm } from './transferForm.js';

const fromAccount = { accountNumber: 'AE070331234567890123456', balance: '100.00' };
const validForm = {
  fromAccountId: 'acc-1',
  toAccountNumber: 'AE46 0260 0010 1533 3443 301',
  amount: '25.50',
  description: '',
};

describe('validateTransferForm', () => {
  it('accepts a valid form (spaces in the account number are fine)', () => {
    expect(validateTransferForm(validForm, fromAccount)).toEqual({});
  });

  it('requires a source account', () => {
    expect(validateTransferForm(validForm, undefined)).toHaveProperty('fromAccountId');
  });

  it.each(['', 'AE12', 'GB070331234567890123456', 'AE07033123456789012345X'])(
    'rejects account number %j',
    (toAccountNumber) => {
      expect(validateTransferForm({ ...validForm, toAccountNumber }, fromAccount)).toHaveProperty(
        'toAccountNumber',
      );
    },
  );

  it('rejects sending to the same account', () => {
    const errors = validateTransferForm({ ...validForm, toAccountNumber: fromAccount.accountNumber }, fromAccount);
    expect(errors.toAccountNumber).toMatch(/same account/);
  });

  it.each(['0', '-1', '1.234', 'abc', ''])('rejects amount %j', (amount) => {
    expect(validateTransferForm({ ...validForm, amount }, fromAccount)).toHaveProperty('amount');
  });

  it('rejects amounts above the available balance', () => {
    const errors = validateTransferForm({ ...validForm, amount: '100.01' }, fromAccount);
    expect(errors.amount).toMatch(/available balance/);
  });
});

describe('helpers', () => {
  it('normalizes account numbers', () => {
    expect(normalizeAccountNumber(' ae46 0260 0010 1533 3443 301 ')).toBe('AE460260001015333443301');
  });

  it('creates unique 32-char hex idempotency keys', () => {
    const a = newIdempotencyKey();
    expect(a).toMatch(/^[0-9a-f]{32}$/);
    expect(newIdempotencyKey()).not.toBe(a);
  });
});
