import { Plus, Minus } from 'lucide-react';

export function QuantityStepper({ quantity, maxStock, onChange, size = 'md' }) {
  const isCompact = size === 'sm';
  return (
    <div
      className="inline-flex items-center rounded-lg border overflow-hidden select-none"
      style={{
        backgroundColor: 'var(--color-accent)',
        borderColor: 'var(--color-accent)',
        color: 'var(--color-accent-ink)',
      }}
    >
      <button
        type="button"
        onClick={() => onChange(quantity - 1)}
        className={`${isCompact ? 'px-1.5 py-1' : 'px-2.5 py-1.5'} hover:bg-black/10 cursor-pointer transition-colors`}
        aria-label="Decrease quantity"
      >
        <Minus className={isCompact ? 'h-3 w-3' : 'h-3.5 w-3.5'} />
      </button>
      <span className={`${isCompact ? 'px-1.5 text-[11px]' : 'px-2.5 text-xs'} font-mono-num font-bold`}>
        {quantity}
      </span>
      <button
        type="button"
        onClick={() => onChange(quantity + 1)}
        disabled={maxStock !== undefined && quantity >= maxStock}
        className={`${isCompact ? 'px-1.5 py-1' : 'px-2.5 py-1.5'} hover:bg-black/10 cursor-pointer transition-colors disabled:opacity-40 disabled:cursor-not-allowed`}
        aria-label="Increase quantity"
      >
        <Plus className={isCompact ? 'h-3 w-3' : 'h-3.5 w-3.5'} />
      </button>
    </div>
  );
}
