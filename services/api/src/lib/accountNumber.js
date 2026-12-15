import { randomInt } from 'node:crypto';

const BANK_CODE = '033';

/**
 * Generate a UAE-IBAN-shaped account number (23 chars: AE + 2 check digits +
 * 3-digit bank code + 16-digit account). Demo only: check digits are not
 * computed with ISO 13616 mod-97.
 * @returns {string}
 */
export function generateAccountNumber() {
  let account = '';
  for (let i = 0; i < 16; i += 1) account += randomInt(0, 10);
  return `AE07${BANK_CODE}${account}`;
}
