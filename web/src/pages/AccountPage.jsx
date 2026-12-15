import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  useGetAccountQuery,
  useGetCategoriesQuery,
  useGetTransactionsQuery,
} from '../services/api.js';
import { formatAccountNumber, formatCategory, formatMoney, getErrorMessage } from '../utils/format.js';
import { useDebouncedValue } from '../hooks/useDebouncedValue.js';
import TransactionTable from '../components/TransactionTable.jsx';
import Pagination from '../components/Pagination.jsx';
import { EmptyState, ErrorMessage, Spinner } from '../components/Feedback.jsx';

const PAGE_SIZE = 15;

export default function AccountPage() {
  const { accountId } = useParams();
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState({ category: '', direction: '', search: '' });
  const search = useDebouncedValue(filters.search);

  // Any filter change starts again from the first page.
  useEffect(() => setPage(1), [filters.category, filters.direction, search]);

  const account = useGetAccountQuery(accountId);
  const categories = useGetCategoriesQuery(accountId);
  const transactions = useGetTransactionsQuery({
    accountId,
    page,
    pageSize: PAGE_SIZE,
    category: filters.category,
    direction: filters.direction,
    search,
  });

  if (account.isLoading) return <Spinner />;
  if (account.error) return <ErrorMessage>{getErrorMessage(account.error)}</ErrorMessage>;

  const update = (field) => (event) => setFilters((f) => ({ ...f, [field]: event.target.value }));
  const { currency } = account.data;

  return (
    <div className="page">
      <Link to="/" className="back-link">← Dashboard</Link>
      <header className="page__header">
        <div>
          <h1>{formatCategory(account.data.type)} account</h1>
          <p className="muted mono">{formatAccountNumber(account.data.accountNumber)}</p>
        </div>
        <div className="balance-badge">
          <span className="muted">Available balance</span>
          <strong>{formatMoney(account.data.balance, currency)}</strong>
        </div>
      </header>

      <section className="card">
        <div className="filters">
          <label className="field field--inline">
            <span>Search</span>
            <input
              type="search"
              placeholder="Merchant or description"
              value={filters.search}
              onChange={update('search')}
            />
          </label>
          <label className="field field--inline">
            <span>Category</span>
            <select value={filters.category} onChange={update('category')}>
              <option value="">All</option>
              {categories.data?.map((c) => (
                <option key={c} value={c}>{formatCategory(c)}</option>
              ))}
            </select>
          </label>
          <label className="field field--inline">
            <span>Type</span>
            <select value={filters.direction} onChange={update('direction')}>
              <option value="">All</option>
              <option value="debit">Money out</option>
              <option value="credit">Money in</option>
            </select>
          </label>
        </div>

        {transactions.error && <ErrorMessage>{getErrorMessage(transactions.error)}</ErrorMessage>}
        {transactions.isLoading && <Spinner />}
        {transactions.data && transactions.data.items.length === 0 && (
          <EmptyState title="No transactions found">Try different filters.</EmptyState>
        )}
        {transactions.data?.items.length > 0 && (
          <>
            <div className={transactions.isFetching ? 'is-refreshing' : undefined}>
              <TransactionTable transactions={transactions.data.items} currency={currency} />
            </div>
            <Pagination
              page={transactions.data.page}
              totalPages={transactions.data.totalPages}
              total={transactions.data.total}
              onPageChange={setPage}
              disabled={transactions.isFetching}
            />
          </>
        )}
      </section>
    </div>
  );
}
