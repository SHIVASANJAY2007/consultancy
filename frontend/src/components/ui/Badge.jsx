export function Badge({ children, tone = 'neutral', className = '' }) {
  const tones = {
    neutral: { bg: 'var(--color-surface-subtle)', fg: 'var(--color-ink-muted)', border: 'var(--color-border)' },
    accent: { bg: 'var(--color-accent-soft)', fg: 'var(--color-accent-text)', border: 'var(--color-accent)' },
    success: { bg: 'var(--color-success-soft)', fg: 'var(--color-success)', border: 'var(--color-success)' },
    warning: { bg: 'var(--color-warning-soft)', fg: 'var(--color-warning)', border: 'var(--color-warning)' },
    danger: { bg: 'var(--color-danger-soft)', fg: 'var(--color-danger)', border: 'var(--color-danger)' },
    info: { bg: 'var(--color-info-soft)', fg: 'var(--color-info)', border: 'var(--color-info)' },
    dark: { bg: 'var(--color-btn-dark-bg)', fg: 'var(--color-btn-dark-fg)', border: 'var(--color-btn-dark-border)' },
  };
  const t = tones[tone] || tones.neutral;

  return (
    <span
      style={{ backgroundColor: t.bg, color: t.fg, borderColor: t.border }}
      className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-semibold border whitespace-nowrap ${className}`}
    >
      {children}
    </span>
  );
}
