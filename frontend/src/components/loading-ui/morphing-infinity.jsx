import { useId } from 'react';

const INFINITY_PATH =
  'M 26,50 C 26,27 52,27 60,50 C 68,73 94,73 94,50 C 94,27 68,27 60,50 C 52,73 26,73 26,50 Z';

export function MorphingInfinity({
  className = 'size-24',
  label = 'Loading',
  showLabel = true,
  fullScreen = false,
  containerClassName = '',
}) {
  const gradId = useId();

  return (
    <div
      className={`flex flex-col items-center justify-center gap-3 select-none ${
        fullScreen ? 'min-h-screen w-full px-6' : 'w-full py-10 px-4 rounded-2xl border'
      } ${containerClassName}`}
      style={{
        backgroundColor: 'var(--color-bg)',
        color: 'var(--color-ink)',
        borderColor: fullScreen ? 'transparent' : 'var(--color-border)',
      }}
      role="status"
      aria-live="polite"
      aria-label={`${label} .....`}
    >
      <div className="relative flex items-center justify-center">
        <div
          className="absolute inset-2 rounded-full blur-xl opacity-25 pointer-events-none"
          style={{ backgroundColor: 'var(--color-tertiary)' }}
        />
        <svg
          viewBox="0 0 120 100"
          fill="none"
          className={`relative shrink-0 ${className}`}
          aria-hidden="true"
        >
          <defs>
            <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="var(--color-ink)" />
              <stop offset="50%" stopColor="var(--color-tertiary)" />
              <stop offset="100%" stopColor="var(--color-ink)" />
            </linearGradient>
          </defs>

          <g className="animate-infinity-morph">
            <path
              d={INFINITY_PATH}
              stroke="var(--color-ink)"
              strokeOpacity="0.14"
              strokeWidth="7"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d={INFINITY_PATH}
              pathLength="100"
              stroke="var(--color-tertiary)"
              strokeOpacity="0.4"
              strokeWidth="7"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="animate-infinity-flow-reverse"
            />
            <path
              d={INFINITY_PATH}
              pathLength="100"
              stroke={`url(#${gradId})`}
              strokeWidth="7"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="animate-infinity-flow"
            />
          </g>
        </svg>
      </div>

      {showLabel && (
        <div
          className="font-display text-sm sm:text-base font-semibold tracking-wide flex items-center gap-0.5"
          style={{ color: 'var(--color-ink)' }}
        >
          <span>{label}</span>
          <span className="inline-flex items-center ml-1 tracking-widest font-mono-num">
            {[0, 1, 2, 3, 4].map((dot) => (
              <span
                key={dot}
                className="animate-loading-dot"
                style={{ animationDelay: `${dot * 140}ms` }}
              >
                .
              </span>
            ))}
          </span>
        </div>
      )}
    </div>
  );
}

export function MorphingInfinityDemo() {
  return <MorphingInfinity className="size-24" />;
}
