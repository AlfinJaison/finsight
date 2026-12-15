/**
 * Client-side validation for the transfer form. Mirrors the API rules for fast
 * feedback; the server remains the source of truth.
 */

const ACCOUNT_NUMBER = /^AE\d{21}$/;
const AMOUNT = /^\d{1,13}(\.\d{1,2})?$/;

export function normalizeAccountNumber(value) {
  return value.replace(/\s+/g, '').toUpperCase();
}

/**
 * @param {{ fromAccountId: string, toAccountNumber: string, amount: string, description: string }} form
 * @param {{ accountNumber: string, balance: string } | undefined} fromAccount
 * @returns {Record<string, string>} field -> message (empty when valid)
 */
export function validateTransferForm(form, fromAccount) {
  const errors = {};
  const toAccountNumber = normalizeAccountNumber(form.toAccountNumber);
  const amount = form.amount.trim();

  if (!fromAccount) errors.fromAccountId = 'Choose an account to send from';

  if (!ACCOUNT_NUMBER.test(toAccountNumber)) {
    errors.toAccountNumber = 'Enter a 23-character account number starting with AE';
  } else if (fromAccount && toAccountNumber === fromAccount.accountNumber) {
    errors.toAccountNumber = 'You cannot transfer to the same account';
  }

  if (!AMOUNT.test(amount) || Number(amount) <= 0) {
    errors.amount = 'Enter a positive amount with up to 2 decimals';
  } else if (fromAccount && Number(amount) > Number(fromAccount.balance)) {
    errors.amount = 'Amount exceeds the available balance';
  }

  if (form.description.length > 140) errors.description = 'Keep the reference under 140 characters';

  return errors;
}

/**
 * Unique key per transfer *attempt*. Retrying the same submission reuses it, so
 * a double click or network retry can never send money twice.
 * Uses getRandomValues, which (unlike randomUUID) also works on plain-HTTP LAN addresses.
 */
export function newIdempotencyKey() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}
