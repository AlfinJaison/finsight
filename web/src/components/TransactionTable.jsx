import { formatCategory, formatDateTime, formatMoney, formatSignedMoney } from '../utils/format.js';

/** Ledger rows with running balance. */
export default function TransactionTable({ transactions, currency = 'AED' }) {
  return (
    <div className="table-wrap">
      <table className="table">
        <thead>
          <tr>
            <th scope="col">Date</th>
            <th scope="col">Description</th>
            <th scope="col">Category</th>
            <th scope="col" className="num">Amount</th>
            <th scope="col" className="num hide-sm">Balance</th>
          </tr>
        </thead>
        <tbody>
          {transactions.map((tx) => (
            <tr key={tx.id}>
              <td className="nowrap">{formatDateTime(tx.createdAt)}</td>
              <td>{tx.description}</td>
              <td>
                <span className={`chip chip--${tx.category}`}>{formatCategory(tx.category)}</span>
              </td>
              <td className={`num nowrap amount amount--${tx.direction}`}>
                {formatSignedMoney(tx.amount, tx.direction, currency)}
              </td>
              <td className="num nowrap hide-sm muted">{formatMoney(tx.balanceAfter, currency)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
