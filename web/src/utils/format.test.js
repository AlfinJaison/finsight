import { describe, expect, it } from 'vitest';
import {
  formatAccountNumber,
  formatCategory,
  formatSignedMoney,
  getErrorMessage,
  maskAccountNumber,
} from './format.js';

describe('format utils', () => {
  it('groups account numbers in blocks of four', () => {
    expect(formatAccountNumber('AE070331234567890123456')).toBe('AE07 0331 2345 6789 0123 456');
  });

  it('masks account numbers', () => {
    expect(maskAccountNumber('AE070331234567890123456')).toBe('•••• 3456');
  });

  it('signs amounts by direction', () => {
    expect(formatSignedMoney('10.5', 'debit')).toMatch(/^-.*10\.50$/);
    expect(formatSignedMoney('10.5', 'credit')).toMatch(/^\+.*10\.50$/);
  });

  it('capitalizes categories', () => {
    expect(formatCategory('groceries')).toBe('Groceries');
  });

  describe('getErrorMessage', () => {
    it('returns null without an error', () => {
      expect(getErrorMessage(undefined)).toBeNull();
    });

    it('explains network failures', () => {
      expect(getErrorMessage({ status: 'FETCH_ERROR' })).toMatch(/Cannot reach the server/);
    });

    it('uses the API message, or joins validation details', () => {
      expect(getErrorMessage({ status: 422, data: { error: { message: 'Insufficient funds' } } })).toBe(
        'Insufficient funds',
      );
      expect(
        getErrorMessage({
          status: 400,
          data: { error: { code: 'VALIDATION_ERROR', message: 'x', details: [{ message: 'A' }, { message: 'B' }] } },
        }),
      ).toBe('A. B');
    });
  });
});
