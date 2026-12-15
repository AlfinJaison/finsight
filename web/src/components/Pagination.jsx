export default function Pagination({ page, totalPages, total, onPageChange, disabled }) {
  return (
    <nav className="pagination" aria-label="Pagination">
      <button
        type="button"
        className="btn btn--ghost btn--sm"
        disabled={disabled || page <= 1}
        onClick={() => onPageChange(page - 1)}
      >
        ← Previous
      </button>
      <span className="muted">
        Page {page} of {totalPages} · {total} transactions
      </span>
      <button
        type="button"
        className="btn btn--ghost btn--sm"
        disabled={disabled || page >= totalPages}
        onClick={() => onPageChange(page + 1)}
      >
        Next →
      </button>
    </nav>
  );
}
