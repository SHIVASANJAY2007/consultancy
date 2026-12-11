import { Link, useNavigate } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';

export function PageHeader({ breadcrumbs = [], title, subtitle, actions }) {
  const navigate = useNavigate();
  return (
    <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {breadcrumbs.length > 0 && (
          <nav className="mb-1 flex flex-wrap items-center gap-1 text-xs" style={{ color: 'var(--color-ink-muted)' }}>
            {breadcrumbs.map((b, idx) => (
              <span key={b.label} className="inline-flex items-center gap-1 whitespace-nowrap">
                {idx > 0 && <ChevronRight className="h-3 w-3 opacity-60" />}
                {idx < breadcrumbs.length - 1 ? (
                  b.to ? (
                    <Link to={b.to} className="hover:underline cursor-pointer">
                      {b.label}
                    </Link>
                  ) : (
                    <button type="button" onClick={() => navigate(-(breadcrumbs.length - idx))} className="hover:underline cursor-pointer">
                      {b.label}
                    </button>
                  )
                ) : (
                  <span style={{ color: 'var(--color-ink)' }}>{b.label}</span>
                )}
              </span>
            ))}
          </nav>
        )}
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight" style={{ color: 'var(--color-ink)' }}>
          {title}
        </h1>
        {subtitle && (
          <p className="text-sm mt-0.5" style={{ color: 'var(--color-ink-muted)' }}>
            {subtitle}
          </p>
        )}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
    </div>
  );
}
