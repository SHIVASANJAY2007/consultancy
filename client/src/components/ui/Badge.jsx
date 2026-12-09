export function Badge({ children, tone = 'neutral', className = '' }) {
  const tones = {
    neutral: { bg: 'var(--color-surface-subtle)', fg: 'var(--color-ink-muted)', border: 'var(--color-border)' },
    accent: { bg: 'var(--color-accent-soft)', fg: 'var(--color-accent-text)', border: '#E8D590' },
    success: { bg: 'var(--color-success-soft)', fg: 'var(--color-success)', border: '#CBE7D5' },
    warning: { bg: 'var(--color-warning-soft)', fg: 'var(--color-warning)', border: '#F5D5B0' },
    danger: { bg: 'var(--color-danger-soft)', fg: 'var(--color-danger)', border: '#F2C6C5' },
    info: { bg: 'var(--color-info-soft)', fg: 'var(--color-info)', border: '#C9DBF2' },
    dark: { bg: 'var(--color-ink)', fg: '#FFFFFF', border: 'var(--color-ink)' },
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
