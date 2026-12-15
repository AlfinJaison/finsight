import { formatCategory, formatMoney } from '../utils/format.js';

/**
 * Horizontal bar chart of spending by category. Built with plain HTML/CSS:
 * accessible (it is a real list with readable text) and no chart library needed.
 *
 * @param {{ data: Array<{ category: string, total: string, share: number, count: number }>,
 *           currency?: string }} props
 */
export default function SpendingChart({ data, currency = 'AED' }) {
  if (!data?.length) {
    return <p className="muted">No spending in this period.</p>;
  }

  const max = Math.max(...data.map((d) => Number(d.total)));

  return (
    <ul className="bar-chart" aria-label="Spending by category">
      {data.map((item) => (
        <li key={item.category} className="bar-chart__row">
          <span className="bar-chart__label">{formatCategory(item.category)}</span>
          <span className="bar-chart__track">
            <span
              className="bar-chart__bar"
              style={{ width: `${Math.max(2, (Number(item.total) / max) * 100)}%` }}
            />
          </span>
          <span className="bar-chart__value">
            {formatMoney(item.total, currency)}
            <span className="bar-chart__share">{item.share}%</span>
          </span>
        </li>
      ))}
    </ul>
  );
}
