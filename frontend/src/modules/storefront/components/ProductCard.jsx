import { Plus, ArrowUpRight, Lock } from 'lucide-react';
import { useLanguage } from '../../../contexts/LanguageContext';
import { formatINR } from '../../../utils/formatters';
import { getProductImageUrl } from '../../../utils/productImages';
import { Button } from '../../../components/ui/Button';
import { Badge } from '../../../components/ui/Badge';
import { QuantityStepper } from './QuantityStepper';

export function ProductCard({ product, inCartQty, isAuthenticated, onOpenProduct, onAddToCart, onUpdateQty }) {
  const { t, lang, productName, categoryName, brandName, unitCode } = useLanguage();

  const mrp = Number(product.mrp || 0);
  const price = Number(product.sellingPrice || 0);
  const savings = Math.max(0, mrp - price);
  const discountPct = mrp > 0 ? Math.round((savings / mrp) * 100) : 0;
  const isLowStock = product.inStock && Number(product.availableStock) > 0 && Number(product.availableStock) <= 8;

  return (
    <article
      className="erp-card p-3.5 sm:p-4 flex flex-col justify-between gap-3 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md group"
    >
      <div>
        <button
          type="button"
          onClick={() => onOpenProduct?.(product)}
          className="block w-full text-left relative rounded-xl overflow-hidden mb-3 border cursor-pointer"
          style={{
            backgroundColor: 'var(--color-image-well)',
            borderColor: 'var(--color-border)',
          }}
          aria-label={`${t('shop.viewProduct')}: ${productName(product)}`}
        >
          <img
            src={getProductImageUrl(product)}
            alt={productName(product)}
            loading="lazy"
            className={`w-full h-40 object-cover transition-transform duration-300 group-hover:scale-105 ${
              !product.inStock ? 'opacity-55 grayscale-[35%]' : ''
            }`}
          />

          <div className="absolute top-2 left-2 right-2 flex items-start justify-between gap-1.5 pointer-events-none">
            {discountPct > 0 ? (
              <span
                className="px-2 py-0.5 rounded-md text-[10px] font-bold font-mono-num shadow-sm"
                style={{
                  backgroundColor: 'var(--color-accent)',
                  color: 'var(--color-accent-ink)',
                }}
              >
                {discountPct}% OFF
              </span>
            ) : (
              <span
                className="text-[10px] font-bold uppercase tracking-wider truncate px-2 py-0.5 rounded-md border backdrop-blur-sm"
                style={{
                  backgroundColor: 'var(--color-surface)',
                  borderColor: 'var(--color-border)',
                  color: 'var(--color-ink-muted)',
                }}
              >
                {categoryName(product.category) || t('shop.houseBrand')}
              </span>
            )}

            <Badge tone={!product.inStock ? 'danger' : isLowStock ? 'warning' : 'success'}>
              {!product.inStock
                ? t('shop.outOfStock')
                : isLowStock
                ? t('shop.lowStockLeft', { count: product.availableStock })
                : t('shop.inStock')}
            </Badge>
          </div>

          <div className="absolute bottom-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none">
            <span
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-semibold border shadow-sm"
              style={{
                backgroundColor: 'var(--color-surface)',
                borderColor: 'var(--color-border)',
                color: 'var(--color-ink)',
              }}
            >
              {isAuthenticated ? (
                <>
                  {t('shop.viewProduct')} <ArrowUpRight className="h-3 w-3" />
                </>
              ) : (
                <>
                  <Lock className="h-3 w-3" /> {t('shop.signIn')}
                </>
              )}
            </span>
          </div>
        </button>

        <div className="flex items-center justify-between gap-2 text-[11px]" style={{ color: 'var(--color-ink-muted)' }}>
          <span className="truncate">{categoryName(product.category) || t('shop.houseBrand')}</span>
          {product.unit && (
            <span className="font-mono-num shrink-0 px-1.5 py-0.5 rounded bg-[var(--color-surface-subtle)] border border-[var(--color-border)] text-[10px] font-semibold">
              {unitCode(product.unit)}
            </span>
          )}
        </div>

        <h3 className="font-semibold text-sm leading-snug mt-1">
          <button
            type="button"
            onClick={() => onOpenProduct?.(product)}
            className="text-left hover:underline line-clamp-2 block cursor-pointer"
          >
            {productName(product)}
          </button>
        </h3>

        <p className="text-[11px] mt-1 truncate" style={{ color: 'var(--color-ink-muted)' }}>
          {brandName(product.brand) || t('shop.houseBrand')} · GST {product.taxRate}%
        </p>
      </div>

      <div
        className="flex items-center justify-between gap-2 pt-3 border-t"
        style={{ borderColor: 'var(--color-border)' }}
      >
        <div className="min-w-0">
          <div className="font-mono-num text-base font-bold leading-tight" style={{ color: 'var(--color-ink)' }}>
            {formatINR(price)}
          </div>
          <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
            {mrp > price && (
              <span className="font-mono-num text-[11px] line-through" style={{ color: 'var(--color-ink-muted)' }}>
                {formatINR(mrp)}
              </span>
            )}
            {savings > 0 && (
              <span className="text-[10px] font-bold" style={{ color: 'var(--color-success)' }}>
                {lang === 'ta' ? `சேமிப்பு ${formatINR(savings)}` : `Save ${formatINR(savings)}`}
              </span>
            )}
          </div>
        </div>

        {inCartQty > 0 ? (
          <QuantityStepper
            quantity={inCartQty}
            maxStock={product.availableStock}
            onChange={(qty) => onUpdateQty(product.id, qty)}
          />
        ) : (
          <Button size="sm" disabled={!product.inStock} onClick={() => onAddToCart(product)}>
            <Plus className="h-3.5 w-3.5" />
            {product.inStock ? t('shop.addBtn') : t('shop.outOfStock')}
          </Button>
        )}
      </div>
    </article>
  );
}
