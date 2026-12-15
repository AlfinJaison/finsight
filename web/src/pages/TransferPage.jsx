import { useEffect, useMemo, useState } from 'react';
import { useCreateTransferMutation, useGetAccountsQuery, useGetTransfersQuery } from '../services/api.js';
import {
  formatAccountNumber,
  formatCategory,
  formatDateTime,
  formatMoney,
  getErrorMessage,
  maskAccountNumber,
} from '../utils/format.js';
import {
  newIdempotencyKey,
  normalizeAccountNumber,
  validateTransferForm,
} from '../features/transfers/transferForm.js';
import { useToast } from '../context/ToastContext.jsx';
import { EmptyState, ErrorMessage, Spinner } from '../components/Feedback.jsx';

const EMPTY_FORM = { fromAccountId: '', toAccountNumber: '', amount: '', description: '' };
const DEMO_BENEFICIARY = { label: 'Bob Mathews (demo)', accountNumber: 'AE460260001015333443301' };

export default function TransferPage() {
  const accounts = useGetAccountsQuery();
  const transfers = useGetTransfersQuery(10);
  const [createTransfer, { isLoading, error, reset }] = useCreateTransferMutation();
  const { notify } = useToast();

  const [form, setForm] = useState(EMPTY_FORM);
  const [touched, setTouched] = useState(false);
  const [idempotencyKey, setIdempotencyKey] = useState(newIdempotencyKey);
  const [completed, setCompleted] = useState(null);

  // Preselect the first account once accounts load.
  useEffect(() => {
    if (!form.fromAccountId && accounts.data?.length) {
      setForm((f) => ({ ...f, fromAccountId: accounts.data[0].id }));
    }
  }, [accounts.data, form.fromAccountId]);

  const fromAccount = accounts.data?.find((a) => a.id === form.fromAccountId);
  const errors = useMemo(() => validateTransferForm(form, fromAccount), [form, fromAccount]);
  const isValid = Object.keys(errors).length === 0;

  // Quick picks: the user's other accounts plus a demo beneficiary.
  const quickPicks = [
    ...(accounts.data ?? [])
      .filter((a) => a.id !== form.fromAccountId)
      .map((a) => ({ label: `My ${a.type} ${maskAccountNumber(a.accountNumber)}`, accountNumber: a.accountNumber })),
    DEMO_BENEFICIARY,
  ].filter((p, i, all) => all.findIndex((x) => x.accountNumber === p.accountNumber) === i);

  const update = (field) => (event) => {
    setForm((f) => ({ ...f, [field]: event.target.value }));
    reset();
  };

  async function handleSubmit(event) {
    event.preventDefault();
    setTouched(true);
    if (!isValid) return;

    try {
      const transfer = await createTransfer({
        idempotencyKey,
        fromAccountId: form.fromAccountId,
        toAccountNumber: normalizeAccountNumber(form.toAccountNumber),
        amount: form.amount.trim(),
        description: form.description.trim() || undefined,
      }).unwrap();
      setCompleted(transfer);
      notify(`Sent ${formatMoney(transfer.amount, transfer.currency)} to ${transfer.toAccountNumber}`);
    } catch {
      // Keep the same idempotency key so a retry of this attempt is safe.
    }
  }

  function startNewTransfer() {
    setCompleted(null);
    setTouched(false);
    setIdempotencyKey(newIdempotencyKey());
    setForm({ ...EMPTY_FORM, fromAccountId: form.fromAccountId });
    reset();
  }

  if (accounts.isLoading) return <Spinner />;
  if (accounts.error) return <ErrorMessage>{getErrorMessage(accounts.error)}</ErrorMessage>;

  const showError = (field) => touched && errors[field];

  return (
    <div className="page">
      <header className="page__header">
        <div>
          <h1>Transfers</h1>
          <p className="muted">Instant transfers between FinSight accounts. Daily limit AED 50,000.</p>
        </div>
      </header>

      <section className="grid grid--2">
        <div className="card">
          {completed ? (
            <div className="success-panel">
              <div className="success-panel__icon" aria-hidden="true">✓</div>
              <h2>Transfer complete</h2>
              <dl className="details">
                <dt>Amount</dt>
                <dd>{formatMoney(completed.amount, completed.currency)}</dd>
                <dt>To</dt>
                <dd>{completed.toAccountNumber}</dd>
                <dt>Reference</dt>
                <dd>{completed.description || '—'}</dd>
                <dt>Transaction ID</dt>
                <dd className="mono small">{completed.id}</dd>
              </dl>
              <button type="button" className="btn btn--primary" onClick={startNewTransfer}>
                Make another transfer
              </button>
            </div>
          ) : (
            <form className="form" onSubmit={handleSubmit} noValidate>
              <h2 className="card__title">New transfer</h2>

              <label className="field">
                <span>From</span>
                <select value={form.fromAccountId} onChange={update('fromAccountId')}>
                  {accounts.data.map((a) => (
                    <option key={a.id} value={a.id}>
                      {formatCategory(a.type)} {maskAccountNumber(a.accountNumber)} · {formatMoney(a.balance, a.currency)}
                    </option>
                  ))}
                </select>
              </label>

              <label className="field">
                <span>To account number</span>
                <input
                  value={form.toAccountNumber}
                  onChange={update('toAccountNumber')}
                  placeholder="AE07 0331 2345 6789 0123 456"
                  className="mono"
                  aria-invalid={Boolean(showError('toAccountNumber'))}
                />
                {showError('toAccountNumber') && <small className="field__error">{errors.toAccountNumber}</small>}
              </label>
              <div className="quick-picks">
                {quickPicks.map((p) => (
                  <button
                    key={p.accountNumber}
                    type="button"
                    className="chip chip--button"
                    onClick={() => update('toAccountNumber')({ target: { value: formatAccountNumber(p.accountNumber) } })}
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              <label className="field">
                <span>Amount (AED)</span>
                <input
                  inputMode="decimal"
                  value={form.amount}
                  onChange={update('amount')}
                  placeholder="0.00"
                  aria-invalid={Boolean(showError('amount'))}
                />
                {showError('amount') && <small className="field__error">{errors.amount}</small>}
              </label>

              <label className="field">
                <span>Reference (optional)</span>
                <input value={form.description} onChange={update('description')} maxLength={140} />
              </label>

              <ErrorMessage>{getErrorMessage(error)}</ErrorMessage>

              <button type="submit" className="btn btn--primary btn--block" disabled={isLoading}>
                {isLoading ? 'Sending…' : form.amount ? `Send AED ${form.amount}` : 'Send'}
              </button>
            </form>
          )}
        </div>

        <div className="card">
          <h2 className="card__title">Recent transfers</h2>
          {transfers.isLoading && <Spinner />}
          {transfers.data?.length === 0 && <EmptyState title="No transfers yet" />}
          <ul className="simple-list">
            {transfers.data?.map((t) => (
              <li key={t.id}>
                <span>
                  {t.description || `To ${t.toAccountNumber}`}
                  <span className="muted"> · {formatDateTime(t.createdAt)}</span>
                </span>
                <span className="amount amount--debit">-{formatMoney(t.amount, t.currency)}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </div>
  );
}
