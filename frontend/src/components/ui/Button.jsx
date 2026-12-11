import { Loader2 } from 'lucide-react';

export function Button({
  children,
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  type = 'button',
  className = '',
  ...props
}) {
  const sizes = {
    sm: 'px-2.5 py-1.5 text-xs gap-1.5',
    md: 'px-3.5 py-2 text-sm gap-2',
    lg: 'px-4 py-2.5 text-sm gap-2',
  };

  const stylesByVariant = {
    primary: {
      backgroundColor: 'var(--color-accent)',
      color: 'var(--color-accent-ink)',
      borderColor: 'var(--color-accent)',
    },
    dark: {
      backgroundColor: 'var(--color-btn-dark-bg)',
      color: 'var(--color-btn-dark-fg)',
      borderColor: 'var(--color-btn-dark-border)',
    },
    secondary: {
      backgroundColor: 'var(--color-surface)',
      color: 'var(--color-ink)',
      borderColor: 'var(--color-border-strong)',
    },
    outline: {
      backgroundColor: 'var(--color-surface)',
      color: 'var(--color-ink)',
      borderColor: 'var(--color-border-strong)',
    },
    danger: {
      backgroundColor: 'var(--color-danger-solid)',
      color: '#FFFFFF',
      borderColor: 'var(--color-danger-solid)',
    },
    ghost: {
      backgroundColor: 'transparent',
      color: 'var(--color-ink-muted)',
      borderColor: 'transparent',
    },
  };

  return (
    <button
      type={type}
      disabled={disabled || loading}
      style={stylesByVariant[variant] || stylesByVariant.primary}
      className={`inline-flex items-center justify-center rounded-lg border font-semibold whitespace-nowrap transition-all duration-150 cursor-pointer hover:brightness-[0.97] active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed ${sizes[size]} ${className}`}
      {...props}
    >
      {loading && <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />}
      {children}
    </button>
  );
}
