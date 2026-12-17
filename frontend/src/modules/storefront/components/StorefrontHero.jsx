import {
  Sparkles,
  PhoneCall,
  Truck,
  Store,
  ShieldCheck,
  ArrowDownRight,
  Tag,
  Plus,
  Minus,
} from 'lucide-react';
import { useLanguage } from '../../../contexts/LanguageContext';
import { formatINR } from '../../../utils/formatters';
import { getProductImageUrl } from '../../../utils/productImages';
import { Button } from '../../../components/ui/Button';

export function StorefrontHero({
  store,
  freeThreshold,
  storePhoneClean,
  totalProducts,
  inStockCount,
  categoriesCount,
  topDeals,
  cartQtyById,
  onAddToCart,
  onUpdateQty,
  onOpenProduct,
  onBrowseDeals,
  onScrollToCatalog,
}) {
  const { t, lang, productName, categoryName } = useLanguage();

  return (
    <section className="space-y-4">
      {/* Main Navy & Amber Editorial Hero (DHARSHAN Theme) */}
      <div className="erp-card-dark relative overflow-hidden p-5 sm:p-6 lg:p-7">
        <div
          className="pointer-events-none absolute -top-24 -right-24 h-72 w-72 rounded-full opacity-15 blur-3xl"
          style={{ backgroundColor: '#FFFFFF' }}
        />
        <div className="relative grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-center">
          <div className="lg:col-span-7 space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold uppercase tracking-wider"
                style={{ backgroundColor: '#FFFFFF', color: '#14213D' }}
              >
                <Sparkles className="h-3 w-3" /> {t('shop.badge')}
              </span>
              <span
                className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium border"
                style={{
                  backgroundColor: 'var(--color-charcoal-subtle)',
                  borderColor: 'var(--color-charcoal-border)',
                  color: 'var(--color-charcoal-ink)',
                }}
              >
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
                {lang === 'ta' ? 'நேரடி கவுண்டர் விலை' : 'Counter-Synced MRP & GST'}
              </span>
            </div>

            <h1 className="text-2xl sm:text-3xl lg:text-[2.15rem] font-bold text-white leading-[1.15]">
              {t('shop.heroTitle')}
            </h1>

            <p className="text-sm sm:text-[15px] leading-relaxed max-w-2xl" style={{ color: 'var(--color-charcoal-muted)' }}>
              {t('shop.heroSub', { amount: formatINR(freeThreshold) })}
            </p>

            <div className="pt-1 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={onScrollToCatalog}
                className="inline-flex items-center justify-center gap-2 rounded-lg border px-4 py-2.5 text-sm font-semibold whitespace-nowrap transition-all duration-150 cursor-pointer hover:brightness-95 active:scale-[0.98]"
                style={{ backgroundColor: '#FFFFFF', color: '#14213D', borderColor: '#FFFFFF' }}
              >
                {t('shop.browseAll')}
                <ArrowDownRight className="h-4 w-4" />
              </button>
              {topDeals.length > 0 && (
                <button
                  type="button"
                  onClick={onBrowseDeals}
                  className="inline-flex items-center gap-2 rounded-lg border px-4 py-2.5 text-sm font-semibold cursor-pointer transition-colors hover:bg-white/10"
                  style={{
                    borderColor: 'var(--color-charcoal-border)',
                    backgroundColor: 'var(--color-charcoal-subtle)',
                    color: 'var(--color-charcoal-ink)',
                  }}
                >
                  <Tag className="h-4 w-4" style={{ color: '#FFFFFF' }} />
                  {t('shop.dealsOnly')} ({topDeals.length}+)
                </button>
              )}
              <a
                href={`https://wa.me/91${storePhoneClean}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-semibold hover:underline px-2 py-1"
                style={{ color: '#E4E1D0' }}
              >
                <PhoneCall className="h-3.5 w-3.5" /> {t('shop.whatsappDesk')}
              </a>
            </div>
          </div>

          {/* Right Store Highlights Bento Grid */}
          <div className="lg:col-span-5 grid grid-cols-2 gap-3">
            <div
              className="rounded-xl p-4 border"
              style={{
                backgroundColor: 'var(--color-charcoal-subtle)',
                borderColor: 'var(--color-charcoal-border)',
              }}
            >
              <div className="flex items-center justify-between mb-2">
                <Truck className="h-4 w-4" style={{ color: '#E4E1D0' }} />
                <span className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--color-charcoal-muted)' }}>
                  {lang === 'ta' ? 'டெலிவரி' : 'Delivery'}
                </span>
              </div>
              <div className="font-mono-num text-lg font-bold text-white">{formatINR(freeThreshold)}+</div>
              <div className="text-[11px] mt-0.5" style={{ color: 'var(--color-charcoal-muted)' }}>
                {lang === 'ta' ? 'இலவச ஹோம் டெலிவரி' : 'Free doorstep delivery'}
              </div>
            </div>

            <div
              className="rounded-xl p-4 border"
              style={{
                backgroundColor: 'var(--color-charcoal-subtle)',
                borderColor: 'var(--color-charcoal-border)',
              }}
            >
              <div className="flex items-center justify-between mb-2">
                <Store className="h-4 w-4" style={{ color: '#E4E1D0' }} />
                <span className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--color-charcoal-muted)' }}>
                  {lang === 'ta' ? 'பிக்கப்' : 'Pickup'}
                </span>
              </div>
              <div className="font-display text-lg font-bold text-white">
                {lang === 'ta' ? 'கவுண்டர் ரெடி' : 'Counter Ready'}
              </div>
              <div className="text-[11px] mt-0.5" style={{ color: 'var(--color-charcoal-muted)' }}>
                {lang === 'ta' ? 'பேக்கிங் கட்டணம் இல்லை' : 'Zero delivery fee'}
              </div>
            </div>

            <div
              className="rounded-xl p-4 border"
              style={{
                backgroundColor: 'var(--color-charcoal-subtle)',
                borderColor: 'var(--color-charcoal-border)',
              }}
            >
              <div className="font-mono-num text-xl font-bold text-white">{inStockCount}</div>
              <div className="text-[11px] mt-0.5" style={{ color: 'var(--color-charcoal-muted)' }}>
                {lang === 'ta' ? `மொத்த ${totalProducts} பொருட்களில் கையிருப்பு` : `Items in stock (${totalProducts} total)`}
              </div>
            </div>

            <div
              className="rounded-xl p-4 border"
              style={{
                backgroundColor: 'var(--color-charcoal-subtle)',
                borderColor: 'var(--color-charcoal-border)',
              }}
            >
              <div className="font-mono-num text-xl font-bold text-white">{categoriesCount}</div>
              <div className="text-[11px] mt-0.5" style={{ color: 'var(--color-charcoal-muted)' }}>
                {lang === 'ta' ? 'மளிகை பிரிவுகள்' : 'Grocery aisles'}
              </div>
              <div className="text-[10px] mt-1 truncate" style={{ color: '#E4E1D0' }}>
                {store.city || 'Dharapuram'} · COD / Counter
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Today's Top Savings Spotlight Strip */}
      {topDeals.length > 0 && (
        <div
          className="rounded-2xl border p-4 sm:p-5"
          style={{
            backgroundColor: 'var(--color-surface)',
            borderColor: 'var(--color-border)',
            boxShadow: 'var(--shadow-1)',
          }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3.5">
            <div>
              <div className="flex items-center gap-2">
                <span
                  className="inline-flex items-center justify-center h-6 w-6 rounded-md"
                  style={{ backgroundColor: 'var(--color-accent)', color: 'var(--color-accent-ink)' }}
                >
                  <Tag className="h-3.5 w-3.5" />
                </span>
                <h2 className="font-display font-bold text-base sm:text-lg">{t('shop.topDealsTitle')}</h2>
              </div>
              <p className="text-xs mt-0.5" style={{ color: 'var(--color-ink-muted)' }}>
                {t('shop.topDealsSub')}
              </p>
            </div>
            <button
              type="button"
              onClick={onBrowseDeals}
              className="text-xs font-semibold hover:underline cursor-pointer"
              style={{ color: 'var(--color-accent-text)' }}
            >
              {lang === 'ta' ? 'அனைத்து சலுகைகளையும் காண்க →' : 'View all deals →'}
            </button>
          </div>

          <div className="grid grid-flow-col auto-cols-[minmax(220px,1fr)] sm:grid-flow-row sm:grid-cols-2 lg:grid-cols-4 gap-3 overflow-x-auto pb-1">
            {topDeals.slice(0, 4).map((p) => {
              const qty = cartQtyById.get(p.id) || 0;
              const discountPct = p.mrp > 0 ? Math.round(((p.mrp - p.sellingPrice) / p.mrp) * 100) : 0;
              return (
                <div
                  key={p.id}
                  className="rounded-xl border p-3 flex items-center gap-3 transition-colors hover:border-[var(--color-border-strong)]"
                  style={{
                    backgroundColor: 'var(--color-surface-subtle)',
                    borderColor: 'var(--color-border)',
                  }}
                >
                  <button
                    type="button"
                    onClick={() => onOpenProduct?.(p)}
                    className="relative h-16 w-16 rounded-lg overflow-hidden border shrink-0 block cursor-pointer"
                    style={{ backgroundColor: 'var(--color-image-well)', borderColor: 'var(--color-border)' }}
                  >
                    <img
                      src={getProductImageUrl(p)}
                      alt={productName(p)}
                      className="h-full w-full object-cover"
                      loading="lazy"
                    />
                    {discountPct > 0 && (
                      <span
                        className="absolute bottom-0 left-0 right-0 text-center text-[9px] font-bold py-0.5"
                        style={{ backgroundColor: 'var(--color-accent)', color: 'var(--color-accent-ink)' }}
                      >
                        {discountPct}% OFF
                      </span>
                    )}
                  </button>

                  <div className="min-w-0 flex-1">
                    <div className="text-[10px] font-semibold uppercase tracking-wide truncate" style={{ color: 'var(--color-ink-muted)' }}>
                      {categoryName(p.category) || t('shop.houseBrand')}
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenProduct?.(p)}
                      className="text-left font-semibold text-xs leading-snug line-clamp-2 hover:underline block cursor-pointer"
                    >
                      {productName(p)}
                    </button>
                    <div className="mt-1.5 flex items-center justify-between gap-2">
                      <div>
                        <span className="font-mono-num text-sm font-bold">{formatINR(p.sellingPrice)}</span>
                        <span className="ml-1.5 font-mono-num text-[10px] line-through" style={{ color: 'var(--color-ink-muted)' }}>
                          {formatINR(p.mrp)}
                        </span>
                      </div>
                      {qty > 0 ? (
                        <div
                          className="inline-flex items-center rounded-md border overflow-hidden"
                          style={{
                            backgroundColor: 'var(--color-accent)',
                            borderColor: 'var(--color-accent)',
                            color: 'var(--color-accent-ink)',
                          }}
                        >
                          <button
                            type="button"
                            onClick={() => onUpdateQty(p.id, qty - 1)}
                            className="px-1.5 py-1 hover:bg-black/10 cursor-pointer"
                            aria-label="Decrease quantity"
                          >
                            <Minus className="h-3 w-3" />
                          </button>
                          <span className="px-1.5 font-mono-num text-[11px] font-bold">{qty}</span>
                          <button
                            type="button"
                            onClick={() => onUpdateQty(p.id, qty + 1)}
                            className="px-1.5 py-1 hover:bg-black/10 cursor-pointer"
                            aria-label="Increase quantity"
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                        </div>
                      ) : (
                        <Button size="sm" onClick={() => onAddToCart(p)}>
                          <Plus className="h-3 w-3" /> {t('shop.addBtn')}
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
