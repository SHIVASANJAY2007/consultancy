import { AlertCircle, ChevronLeft, ChevronRight, Inbox } from 'lucide-react';
import { Button } from './Button';

export function DataTable({
  columns,
  rows,
  loading = false,
  error = null,
  onRetry,
  emptyTitle = 'No records found',
  emptyDescription = 'Try adjusting your search or filters.',
  meta,
  onPageChange,
  keyField = 'id',
}) {
  if (loading) {
    return (
      <div className="erp-card overflow-hidden">
        <div className="divide-y" style={{ borderColor: 'var(--color-border)' }}>
          {[...Array(5)].map((_, idx) => (
            <div key={idx} className="flex items-center gap-4 px-4 py-3.5 animate-pulse">
              <div className="h-4 w-1/4 rounded" style={{ backgroundColor: 'var(--color-surface-subtle)' }} />
              <div className="h-4 w-1/3 rounded" style={{ backgroundColor: 'var(--color-surface-subtle)' }} />
              <div className="h-4 w-1/5 rounded ml-auto" style={{ backgroundColor: 'var(--color-surface-subtle)' }} />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="erp-card p-8 text-center">
        <AlertCircle className="h-8 w-8 mx-auto mb-2" style={{ color: 'var(--color-danger)' }} />
        <p className="text-sm font-medium" style={{ color: 'var(--color-ink)' }}>
          {error}
        </p>
        {onRetry && (
          <Button variant="secondary" size="sm" onClick={onRetry} className="mt-3">
            Retry
          </Button>
        )}
      </div>
    );
  }

  if (!rows || rows.length === 0) {
    return (
      <div className="erp-card p-10 text-center">
        <Inbox className="h-8 w-8 mx-auto mb-2 opacity-40" style={{ color: 'var(--color-ink-muted)' }} />
        <p className="text-sm font-medium" style={{ color: 'var(--color-ink)' }}>
          {emptyTitle}
        </p>
        <p className="text-xs mt-1" style={{ color: 'var(--color-ink-muted)' }}>
          {emptyDescription}
        </p>
      </div>
    );
  }

  return (
    <div className="erp-card overflow-hidden">
      <div className="overflow-x-auto lg:overflow-x-visible">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr
              className="border-b text-[11px] uppercase tracking-wider"
              style={{
                backgroundColor: 'var(--color-surface-subtle)',
                borderColor: 'var(--color-border)',
                color: 'var(--color-ink-muted)',
              }}
            >
              {columns.map((col) => (
                <th
                  key={col.key}
                  className={`px-2 sm:px-2.5 py-2 font-semibold whitespace-nowrap ${
                    col.align === 'right' ? 'text-right' : ''
                  }`}
                >
                  {col.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y" style={{ borderColor: 'var(--color-border)' }}>
            {rows.map((row, idx) => (
              <tr
                key={row[keyField] ?? idx}
                className="transition-colors hover:bg-[var(--color-surface-subtle)]"
              >
                {columns.map((col) => (
                  <td
                    key={col.key}
                    className={`px-2 sm:px-2.5 py-2 align-middle ${col.align === 'right' ? 'text-right' : ''} ${
                      col.mono ? 'font-mono-num' : ''
                    }`}
                  >
                    {col.render ? col.render(row) : row[col.key] ?? '—'}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {meta && meta.totalPages > 1 && (
        <div
          className="flex flex-wrap items-center justify-between gap-3 border-t px-4 py-2.5 text-xs"
          style={{ borderColor: 'var(--color-border)', color: 'var(--color-ink-muted)' }}
        >
          <span>
            Page <strong style={{ color: 'var(--color-ink)' }}>{meta.page}</strong> of{' '}
            <strong style={{ color: 'var(--color-ink)' }}>{meta.totalPages}</strong> ({meta.total} total)
          </span>
          <div className="flex items-center gap-1.5">
            <Button
              variant="secondary"
              size="sm"
              disabled={meta.page <= 1}
              onClick={() => onPageChange?.(meta.page - 1)}
            >
              <ChevronLeft className="h-3.5 w-3.5" /> Prev
            </Button>
            <Button
              variant="secondary"
              size="sm"
              disabled={meta.page >= meta.totalPages}
              onClick={() => onPageChange?.(meta.page + 1)}
            >
              Next <ChevronRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
