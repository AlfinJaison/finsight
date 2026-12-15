/**
 * Money helpers.
 *
 * All amounts are handled as integer minor units (1 AED = 100 fils) to avoid
 * floating-point errors such as 0.1 + 0.2 !== 0.3. Decimal strings are only
 * used at the API boundary.
 */

// Up to 13 integer digits keeps every value below Number.MAX_SAFE_INTEGER.
const DECIMAL_AMOUNT = /^\d{1,13}(\.\d{1,2})?$/;

/**
 * Parse a decimal amount ("125.5", "100", 42.75) into minor units (12550, 10000, 4275).
 * @param {string|number} value
 * @returns {number}
 * @throws {RangeError} when the value is not a non-negative amount with at most 2 decimals
 */
export function toMinorUnits(value) {
  const text = String(value).trim();
  if (!DECIMAL_AMOUNT.test(text)) {
    throw new RangeError(`Invalid amount: "${value}"`);
  }
  const [whole, fraction = ''] = text.split('.');
  return Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
}

/**
 * Format minor units as a fixed 2-decimal string: 12550 -> "125.50".
 * Accepts strings because node-postgres returns BIGINT columns as strings.
 * @param {number|string|bigint} minor
 * @returns {string}
 */
export function fromMinorUnits(minor) {
  const value = BigInt(minor);
  const sign = value < 0n ? '-' : '';
  const abs = value < 0n ? -value : value;
  const whole = abs / 100n;
  const fraction = (abs % 100n).toString().padStart(2, '0');
  return `${sign}${whole}.${fraction}`;
}

/**
 * Mask an account number for display/logging: AE070331234567890123456 -> ****3456
 * @param {string} accountNumber
 */
export function maskAccountNumber(accountNumber) {
  if (!accountNumber) return '';
  return `****${accountNumber.slice(-4)}`;
}
