import { useState } from 'react';
import { useSelector } from 'react-redux';
import { Link } from 'react-router-dom';
import { selectCurrentUser } from '../features/auth/authSlice.js';
import { useGetAccountsQuery, useGetSummaryQuery } from '../services/api.js';
import {
  formatAccountNumber,
  formatCategory,
  formatDate,
  formatMoney,
  formatSignedMoney,
  getErrorMessage,
} from '../utils/format.js';
import StatTile from '../components/StatTile.jsx';
import SpendingChart from '../components/SpendingChart.jsx';
import { ErrorMessage, Spinner } from '../components/Feedback.jsx';

const PERIODS = [7, 30, 90];

export default function DashboardPage() {
  const user = useSelector(selectCurrentUser);
  const [days, setDays] = useState(30);
  const accounts = useGetAccountsQuery();
  const summary = useGetSummaryQuery(days);

  if (accounts.isLoading || summary.isLoading) return <Spinner />;

  const error = accounts.error || summary.error;
  if (error) {
    return (
      <ErrorMessage onRetry={() => { accounts.refetch(); summary.refetch(); }}>
        {getErrorMessage(error)}
      </ErrorMessage>
    );
  }

  const data = summary.data;
  const currency = data.currency;

  return (
    <div className="page">
      <header className="page__header">
        <div>
          <h1>Hello, {user?.fullName?.split(' ')[0]}</h1>
          <p className="muted">Here is your financial overview.</p>
        </div>
        <div className="segmented" role="group" aria-label="Period">
          {PERIODS.map((p) => (
            <button
              key={p}
              type="button"
              className={`segmented__item ${p === days ? 'segmented__item--active' : ''}`}
              aria-pressed={p === days}
              onClick={() => setDays(p)}
            >
              {p} days
            </button>
          ))}
        </div>
      </header>

      <section className="stats">
        <StatTile label="Total balance" value={formatMoney(data.totalBalance, currency)} hint={`${data.accounts.length} accounts`} />
        <StatTile label={`Spent · ${days}d`} value={formatMoney(data.totals.spent, currency)} tone="negative" />
        <StatTile label={`Income · ${days}d`} value={formatMoney(data.totals.income, currency)} tone="positive" />
        <StatTile
          label={`Net · ${days}d`}
          value={formatMoney(data.totals.net, currency)}
          tone={Number(data.totals.net) >= 0 ? 'positive' : 'negative'}
        />
      </section>

      <section className="grid grid--2">
        <div className="card">
          <h2 className="card__title">Accounts</h2>
          <ul className="account-list">
            {accounts.data.map((account) => (
              <li key={account.id}>
                <Link to={`/accounts/${account.id}`} className="account-item">
                  <div>
                    <div className="account-item__type">{formatCategory(account.type)} account</div>
                    <div className="account-item__number">{formatAccountNumber(account.accountNumber)}</div>
                  </div>
                  <div className="account-item__balance">{formatMoney(account.balance, account.currency)}</div>
                </Link>
              </li>
            ))}
          </ul>
          <Link to="/transfers" className="btn btn--primary btn--sm">Make a transfer</Link>
        </div>

        <div className="card">
          <h2 className="card__title">Spending by category</h2>
          <SpendingChart data={data.byCategory} currency={currency} />
        </div>

        <div className="card">
          <h2 className="card__title">Top merchants</h2>
          <ul className="simple-list">
            {data.topMerchants.map((m) => (
              <li key={m.merchant}>
                <span>{m.merchant} <span className="muted">· {m.count}×</span></span>
                <span>{formatMoney(m.total, currency)}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="card">
          <h2 className="card__title">Recent activity</h2>
          <ul className="simple-list">
            {data.recentTransactions.map((t, i) => (
              <li key={`${t.date}-${i}`}>
                <span>
                  {t.description}
                  <span className="muted"> · {formatDate(t.date)}</span>
                </span>
                <span className={`amount amount--${t.direction}`}>
                  {formatSignedMoney(t.amount, t.direction, currency)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="card card--accent">
        <div>
          <h2 className="card__title">Questions about your money?</h2>
          <p className="muted">
            Try “How much did I spend on dining this month?” or “What are the fees for international transfers?”
          </p>
        </div>
        <Link to="/assistant" className="btn btn--primary">Ask the assistant</Link>
      </section>
    </div>
  );
}
