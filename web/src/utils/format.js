/** Display formatting helpers. Amounts arrive from the API as decimal strings. */

const moneyFormatters = new Map();

/**
 * @param {string|number} value e.g. "1234.50"
 * @param {string} [currency]
 */
export function formatMoney(value, currency = 'AED') {
  if (!moneyFormatters.has(currency)) {
    moneyFormatters.set(
      currency,
      new Intl.NumberFormat('en-AE', { style: 'currency', currency, minimumFractionDigits: 2 }),
    );
  }
  return moneyFormatters.get(currency).format(Number(value));
}

/** Signed amount for ledger rows: debit -> "-AED 10.00". */
export function formatSignedMoney(value, direction, currency = 'AED') {
  const formatted = formatMoney(value, currency);
  return direction === 'debit' ? `-${formatted}` : `+${formatted}`;
}

const dateFormatter = new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
const dateTimeFormatter = new Intl.DateTimeFormat('en-GB', {
  day: '2-digit',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
});

export const formatDate = (value) => dateFormatter.format(new Date(value));
export const formatDateTime = (value) => dateTimeFormatter.format(new Date(value));

/** "groceries" -> "Groceries" */
export function formatCategory(category) {
  if (!category) return '';
  return category.charAt(0).toUpperCase() + category.slice(1);
}

/** AE070331234567890123456 -> AE07 0331 2345 6789 0123 456 (easier to read and compare). */
export function formatAccountNumber(accountNumber) {
  return accountNumber?.replace(/(.{4})(?=.)/g, '$1 ') ?? '';
}

export function maskAccountNumber(accountNumber) {
  return accountNumber ? `•••• ${accountNumber.slice(-4)}` : '';
}

/** Extract a readable message from an RTK Query error. */
export function getErrorMessage(error, fallback = 'Something went wrong. Please try again.') {
  if (!error) return null;
  if (error.status === 'FETCH_ERROR') return 'Cannot reach the server. Is the backend running?';
  const apiError = error.data?.error;
  if (apiError?.details?.length && apiError.code === 'VALIDATION_ERROR') {
    return apiError.details.map((d) => d.message).join('. ');
  }
  return apiError?.message ?? fallback;
}
