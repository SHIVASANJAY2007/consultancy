import { Languages } from 'lucide-react';
import { useLanguage } from '../../contexts/LanguageContext';

export function LanguageToggle({ compact = false, dark = false }) {
  const { lang, setLang } = useLanguage();

  return (
    <div
      className="inline-flex items-center rounded-lg border p-0.5 text-xs font-semibold shrink-0"
      style={{
        backgroundColor: dark ? 'rgba(255,255,255,0.08)' : 'var(--color-surface-subtle)',
        borderColor: dark ? 'rgba(255,255,255,0.2)' : 'var(--color-border)',
      }}
      role="group"
      aria-label="Language switcher"
    >
      {!compact && (
        <Languages
          className="h-3.5 w-3.5 mx-1.5 hidden sm:block"
          style={{ color: dark ? 'var(--color-charcoal-muted)' : 'var(--color-ink-muted)' }}
        />
      )}
      {[
        { code: 'en', label: 'EN' },
        { code: 'ta', label: 'தமிழ்' },
      ].map((opt) => {
        const active = lang === opt.code;
        return (
          <button
            key={opt.code}
            type="button"
            onClick={() => setLang(opt.code)}
            className="px-2 py-1 rounded-md transition-colors cursor-pointer whitespace-nowrap"
            style={{
              backgroundColor: active
                ? dark
                  ? 'var(--color-accent)'
                  : 'var(--color-active-bg)'
                : 'transparent',
              color: active
                ? dark
                  ? 'var(--color-accent-ink)'
                  : 'var(--color-active-fg)'
                : dark
                ? 'var(--color-charcoal-muted)'
                : 'var(--color-ink-muted)',
            }}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
