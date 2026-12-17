import { Plus, PackageCheck, ShieldCheck, CalendarClock, Tag } from 'lucide-react';
import { useLanguage } from '../../../contexts/LanguageContext';
import { formatINR, formatDateIN } from '../../../utils/formatters';
import { getProductImageUrl } from '../../../utils/productImages';
import { Modal } from '../../../components/ui/Modal';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { QuantityStepper } from './QuantityStepper';

export function ProductQuickViewModal({ product, inCartQty, onClose, onAddToCart, onUpdateQty }) {
  const { t, lang, productName, categoryName, brandName, unitCode } = useLanguage();

  if (!product) return null;

  const mrp = Number(product.mrp || 0);
  const price = Number(product.sellingPrice || 0);
  const savings = Math.max(0, mrp - price);
  const discountPct = mrp > 0 ? Math.round((savings / mrp) * 100) : 0;

  return (
    <Modal
      open={Boolean(product)}
      onClose={onClose}
      title={productName(product)}
      subtitle={`${brandName(product.brand) || t('shop.houseBrand')} · ${categoryName(product.category) || t('shop.houseBrand')}`}
      size="md"
    >
      <div className="grid grid-cols-1 sm:grid-cols-12 gap-5 items-start">
        <div
          className="sm:col-span-5 relative rounded-xl overflow-hidden border"
          style={{
            backgroundColor: 'var(--color-image-well)',
            borderColor: 'var(--color-border)',
          }}
        >
          <img
            src={getProductImageUrl(product)}
            alt={productName(product)}
            className="w-full h-52 sm:h-56 object-cover"
          />
          {discountPct > 0 && (
            <span
              className="absolute top-2.5 left-2.5 px-2.5 py-1 rounded-md text-xs font-bold font-mono-num shadow-sm"
              style={{ backgroundColor: 'var(--color-accent)', color: 'var(--color-accent-ink)' }}
            >
              {discountPct}% OFF
            </span>
          )}
        </div>

        <div className="sm:col-span-7 space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={product.inStock ? 'success' : 'danger'}>
              {product.inStock ? t('shop.inStock') : t('shop.outOfStock')}
            </Badge>
            {product.sku && (
              <span className="font-mono-num text-[11px]" style={{ color: 'var(--color-ink-muted)' }}>
                SKU: {product.sku}
              </span>
            )}
          </div>

          <div className="erp-card-subtle p-3.5 space-y-1.5">
            <div className="flex items-baseline gap-2.5">
              <span className="font-mono-num text-2xl font-bold">{formatINR(price)}</span>
              {mrp > price && (
                <span className="font-mono-num text-sm line-through" style={{ color: 'var(--color-ink-muted)' }}>
                  {formatINR(mrp)}
                </span>
              )}
            </div>
            {savings > 0 && (
              <div className="inline-flex items-center gap-1 text-xs font-semibold" style={{ color: 'var(--color-success)' }}>
                <Tag className="h-3.5 w-3.5" />
                {t('shop.youSave', { amount: formatINR(savings) })}
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2.5 text-xs">
            <div className="rounded-lg border p-2.5" style={{ borderColor: 'var(--color-border)' }}>
              <div style={{ color: 'var(--color-ink-muted)' }}>{t('shop.packUnit')}</div>
              <div className="font-semibold mt-0.5">{product.unit ? unitCode(product.unit) : '—'}</div>
            </div>
            <div className="rounded-lg border p-2.5" style={{ borderColor: 'var(--color-border)' }}>
              <div style={{ color: 'var(--color-ink-muted)' }}>{t('shop.taxGst')}</div>
              <div className="font-mono-num font-semibold mt-0.5">{product.taxRate || 0}%</div>
            </div>
            <div className="rounded-lg border p-2.5" style={{ borderColor: 'var(--color-border)' }}>
              <div className="flex items-center gap-1" style={{ color: 'var(--color-ink-muted)' }}>
                <PackageCheck className="h-3.5 w-3.5" /> {t('shop.availability')}
              </div>
              <div className="font-mono-num font-semibold mt-0.5">
                {product.inStock ? t('shop.unitsAvailable', { count: product.availableStock }) : t('shop.outOfStock')}
              </div>
            </div>
            <div className="rounded-lg border p-2.5" style={{ borderColor: 'var(--color-border)' }}>
              <div className="flex items-center gap-1" style={{ color: 'var(--color-ink-muted)' }}>
                <CalendarClock className="h-3.5 w-3.5" /> {t('shop.freshness')}
              </div>
              <div className="font-mono-num font-semibold mt-0.5">
                {product.nearestExpiryDate ? formatDateIN(product.nearestExpiryDate) : lang === 'ta' ? 'புதிய இருப்பு' : 'Fresh Batch'}
              </div>
            </div>
          </div>

          {product.description && (
            <p className="text-xs leading-relaxed" style={{ color: 'var(--color-ink-muted)' }}>
              {product.description}
            </p>
          )}

          <div className="pt-2 flex items-center justify-between gap-3 border-t" style={{ borderColor: 'var(--color-border)' }}>
            <div className="inline-flex items-center gap-1.5 text-[11px]" style={{ color: 'var(--color-ink-muted)' }}>
              <ShieldCheck className="h-3.5 w-3.5" style={{ color: 'var(--color-success)' }} />
              {lang === 'ta' ? 'FEFO புதிய பேட்ச் உறுதி' : 'FEFO Fresh Batch Verified'}
            </div>

            {inCartQty > 0 ? (
              <QuantityStepper
                quantity={inCartQty}
                maxStock={product.availableStock}
                onChange={(qty) => onUpdateQty(product.id, qty)}
              />
            ) : (
              <Button disabled={!product.inStock} onClick={() => onAddToCart(product)}>
                <Plus className="h-4 w-4" />
                {product.inStock ? t('shop.addBtn') : t('shop.outOfStock')}
              </Button>
            )}
          </div>
        </div>
      </div>
    </Modal>
  );
}
