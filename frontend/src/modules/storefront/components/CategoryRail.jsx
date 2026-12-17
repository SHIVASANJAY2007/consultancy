import { SlidersHorizontal, Tag, CheckCircle2, RotateCcw } from 'lucide-react';
import { useLanguage } from '../../../contexts/LanguageContext';

export function CategoryRail({
  categories,
  categoryCounts,
  totalProducts,
  selectedCat,
  onSelectCat,
  inStockOnly,
  onToggleInStockOnly,
  dealsOnly,
  onToggleDealsOnly,
  sortBy,
  onSortChange,
  filteredCount,
  hasActiveFilters,
  onResetFilters,
}) {
  const { t, categoryName } = useLanguage();

  return (
    <section className="space-y-3">
      <div className="flex items-center gap-2 overflow-x-auto md:flex-wrap md:overflow-visible pb-1">
        <button
          type="button"
          onClick={() => onSelectCat('')}
          className="px-3.5 py-2 rounded-xl text-xs font-semibold border whitespace-nowrap cursor-pointer transition-all flex items-center gap-2"
          style={{
            backgroundColor: selectedCat === '' ? 'var(--color-active-bg)' : 'var(--color-surface)',
            color: selectedCat === '' ? 'var(--color-active-fg)' : 'var(--color-ink)',
            borderColor: selectedCat === '' ? 'var(--color-active-border)' : 'var(--color-border)',
          }}
        >
          <span>{t('shop.allCategories')}</span>
          <span
            className="px-1.5 py-0.5 rounded-md font-mono-num text-[10px]"
            style={{
              backgroundColor: selectedCat === '' ? 'rgba(255,255,255,0.16)' : 'var(--color-surface-subtle)',
              color: selectedCat === '' ? 'inherit' : 'var(--color-ink-muted)',
            }}
          >
            {totalProducts}
          </span>
        </button>

        {categories.map((c) => {
          const active = String(selectedCat) === String(c.id);
          const count = categoryCounts.get(String(c.id)) || 0;
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => onSelectCat(String(c.id))}
              className="px-3.5 py-2 rounded-xl text-xs font-semibold border whitespace-nowrap cursor-pointer transition-all flex items-center gap-2"
              style={{
                backgroundColor: active ? 'var(--color-active-bg)' : 'var(--color-surface)',
                color: active ? 'var(--color-active-fg)' : 'var(--color-ink)',
                borderColor: active ? 'var(--color-active-border)' : 'var(--color-border)',
              }}
            >
              <span>{c.name && categoryName(c)}</span>
              <span
                className="px-1.5 py-0.5 rounded-md font-mono-num text-[10px]"
                style={{
                  backgroundColor: active ? 'rgba(255,255,255,0.16)' : 'var(--color-surface-subtle)',
                  color: active ? 'inherit' : 'var(--color-ink-muted)',
                }}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      <div
        className="rounded-xl border px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3"
        style={{
          backgroundColor: 'var(--color-surface)',
          borderColor: 'var(--color-border)',
        }}
      >
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold mr-1" style={{ color: 'var(--color-ink-muted)' }}>
            <SlidersHorizontal className="h-3.5 w-3.5" />
            {t('shop.showingProducts', { count: filteredCount })}
          </span>

          <button
            type="button"
            onClick={onToggleInStockOnly}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer transition-colors"
            style={{
              backgroundColor: inStockOnly ? 'var(--color-success-soft)' : 'var(--color-surface-subtle)',
              color: inStockOnly ? 'var(--color-success)' : 'var(--color-ink-muted)',
              borderColor: inStockOnly ? 'var(--color-success)' : 'var(--color-border)',
            }}
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            {t('shop.inStockOnly')}
          </button>

          <button
            type="button"
            onClick={onToggleDealsOnly}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer transition-colors"
            style={{
              backgroundColor: dealsOnly ? 'var(--color-accent-soft)' : 'var(--color-surface-subtle)',
              color: dealsOnly ? 'var(--color-accent-text)' : 'var(--color-ink-muted)',
              borderColor: dealsOnly ? 'var(--color-accent)' : 'var(--color-border)',
            }}
          >
            <Tag className="h-3.5 w-3.5" />
            {t('shop.dealsOnly')}
          </button>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={onResetFilters}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold hover:underline cursor-pointer"
              style={{ color: 'var(--color-ink-muted)' }}
            >
              <RotateCcw className="h-3 w-3" />
              {t('shop.clearFilters')}
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          <select
            value={sortBy}
            onChange={(e) => onSortChange(e.target.value)}
            aria-label="Sort products"
            className="rounded-lg border px-3 py-1.5 text-xs font-semibold cursor-pointer"
            style={{
              backgroundColor: 'var(--color-surface-subtle)',
              color: 'var(--color-ink)',
              borderColor: 'var(--color-border-strong)',
            }}
          >
            <option value="featured">{t('shop.sortFeatured')}</option>
            <option value="savings">{t('shop.sortSavings')}</option>
            <option value="price-asc">{t('shop.sortPriceAsc')}</option>
            <option value="price-desc">{t('shop.sortPriceDesc')}</option>
            <option value="name">{t('shop.sortName')}</option>
          </select>
        </div>
      </div>
    </section>
  );
}
