/** A single headline number, e.g. total balance. */
export default function StatTile({ label, value, hint, tone = 'default' }) {
  return (
    <div className={`stat stat--${tone}`}>
      <div className="stat__label">{label}</div>
      <div className="stat__value">{value}</div>
      {hint && <div className="stat__hint">{hint}</div>}
    </div>
  );
}
