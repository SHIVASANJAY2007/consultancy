import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ChevronRight,
  Heart,
  ShoppingCart,
  Star,
  Truck,
  Store,
  ShieldCheck,
  CheckCircle2,
  PackageCheck,
  Sparkles,
  AlertTriangle,
  Lock,
} from 'lucide-react';
import { useLanguage } from '../../contexts/LanguageContext';
import { formatINR, formatDateIN } from '../../utils/formatters';
import { getProductImageUrl } from '../../utils/productImages';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { MorphingInfinity } from '@/components/loading-ui/morphing-infinity';
import { QuantityStepper } from './components/QuantityStepper';
import { BuyNowTruckButton } from './components/BuyNowTruckButton';
import { useStorefront } from './StorefrontShell';

function DiscountStarburst({ percent }) {
  if (!percent || percent <= 0) return null;
  return (
    <div
      className="relative h-16 w-16 sm:h-18 sm:w-18 flex items-center justify-center select-none drop-shadow-md"
      aria-label={`${percent}% off`}
    >
      <svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full" aria-hidden="true">
        <path
          d="M50 3 L59 15 L73 9 L76 23 L91 23 L87 38 L98 48 L88 59 L93 73 L78 76 L76 91 L61 87 L50 97 L39 87 L24 91 L22 76 L7 73 L12 59 L2 48 L13 38 L9 23 L24 23 L27 9 L41 15 Z"
          fill="var(--color-charcoal)"
          stroke="var(--color-accent)"
          strokeWidth="3"
        />
      </svg>
      <div className="relative text-center leading-none">
        <div className="font-mono-num font-bold text-sm sm:text-base" style={{ color: 'var(--color-accent)' }}>
          {percent}%
        </div>
        <div className="text-[9px] font-bold uppercase tracking-wider text-white">OFF</div>
      </div>
    </div>
  );
}

export function StorefrontProductPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { t, lang, productName, categoryName, brandName, unitCode } = useLanguage();
  const {
    catalog,
    loading,
    isAuthenticated,
    baseShopPath,
    openAuthModal,
    cartQtyById,
    addToCart,
    updateQty,
    setCartOpen,
    wishlistIds,
    toggleWishlist,
    freeThreshold,
  } = useStorefront();

  const [selectedQty, setSelectedQty] = useState(1);
  const [activeSlide, setActiveSlide] = useState(0); // 0: image, 1: freshness card, 2: pricing card
  const [activeTab, setActiveTab] = useState('detail'); // detail | pricing | return | delivery

  const product = useMemo(
    () => catalog.products.find((p) => String(p.id) === String(id)) || null,
    [catalog.products, id]
  );

  // Related products in the same category (or fallback to other active products)
  const relatedProducts = useMemo(() => {
    if (!product) return [];
    const sameCat = catalog.products.filter(
      (p) => p.id !== product.id && String(p.categoryId) === String(product.categoryId)
    );
    const others =
      sameCat.length >= 4
        ? sameCat
        : [...sameCat, ...catalog.products.filter((p) => p.id !== product.id && String(p.categoryId) !== String(product.categoryId))];
    return others.slice(0, 6);
  }, [catalog.products, product]);

  useEffect(() => {
    setSelectedQty(1);
    setActiveSlide(0);
    setActiveTab('detail');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [id]);

  if (loading && !product) {
    return (
      <main className="flex-1 w-full px-4 sm:px-6 lg:px-8 py-6">
        <MorphingInfinity className="size-24" containerClassName="min-h-[420px]" />
      </main>
    );
  }

  if (!isAuthenticated) {
    return (
      <main className="flex-1 w-full px-4 sm:px-6 lg:px-8 py-12">
        <div
          className="erp-card p-8 sm:p-10 text-center max-w-xl mx-auto space-y-4 border-2"
          style={{ borderColor: 'var(--color-warning)' }}
          role="alert"
        >
          <div
            className="h-14 w-14 mx-auto rounded-2xl flex items-center justify-center"
            style={{ backgroundColor: 'var(--color-warning-soft)', color: 'var(--color-warning)' }}
          >
            <AlertTriangle className="h-7 w-7" />
          </div>
          <div className="space-y-1.5">
            <h1 className="font-display font-bold text-xl">{t('shop.loginRequiredTitle')}</h1>
            <p className="text-sm leading-relaxed" style={{ color: 'var(--color-ink-muted)' }}>
              {t('shop.loginRequiredBody')}
            </p>
          </div>
          <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
            <Button
              size="lg"
              onClick={() =>
                openAuthModal({
                  warning: t('shop.loginRequiredBody'),
                  targetProductId: id,
                  tab: 'customer',
                })
              }
            >
              <Lock className="h-4 w-4" /> {t('shop.loginRequiredCta')}
            </Button>
            <Button variant="secondary" size="lg" onClick={() => navigate(baseShopPath || '/')}>
              <ArrowLeft className="h-4 w-4" /> {t('shop.backToShop')}
            </Button>
          </div>
        </div>
      </main>
    );
  }

  if (!product) {
    return (
      <main className="flex-1 w-full px-4 sm:px-6 lg:px-8 py-12">
        <div className="erp-card p-10 text-center max-w-lg mx-auto space-y-3">
          <PackageCheck className="h-10 w-10 mx-auto" style={{ color: 'var(--color-ink-muted)' }} />
          <h1 className="font-display font-bold text-xl">{t('shop.productNotFound')}</h1>
          <p className="text-xs" style={{ color: 'var(--color-ink-muted)' }}>
            {t('shop.productNotFoundSub')}
          </p>
          <Button onClick={() => navigate(baseShopPath || '/')}>
            <ArrowLeft className="h-4 w-4" /> {t('shop.backToShop')}
          </Button>
        </div>
      </main>
    );
  }

  const mrp = Number(product.mrp || 0);
  const price = Number(product.sellingPrice || 0);
  const savings = Math.max(0, mrp - price);
  const discountPct = mrp > 0 ? Math.round((savings / mrp) * 100) : 0;
  const inCartQty = cartQtyById.get(product.id) || 0;
  const isWishlisted = wishlistIds.includes(product.id);
  const deliveryFee = Number(catalog.store.deliveryFee || 30);
  const storeHours = catalog.store.operatingHours || 'Open Daily 7:00 AM – 10:00 PM';
  const loyaltyPtsEstimate = Math.max(
    1,
    Math.floor((price / 100) * Number(catalog.store.loyaltyPointsPer100 || 2))
  );

  const defaultDescription =
    lang === 'ta'
      ? `${brandName(product.brand) || t('shop.houseBrand')} வழங்கும் தரமான ${productName(product)}. ${categoryName(product.category) || 'மளிகை'} பிரிவில் உள்ள இந்தப் பொருள், எங்கள் கடை கவுண்டர் POS விலைக்கு இணையாகவும் FEFO புதிய பேட்ச் சோதனையுடனும் வழங்கப்படுகிறது.`
      : `Fresh, counter-verified ${productName(product)} from ${brandName(product.brand) || t('shop.houseBrand')} under ${categoryName(product.category) || 'Provisions'}. Synced live with our store POS inventory and checked via FEFO batch rotation before packing.`;

  const specRows = [
    { label: 'SKU', value: product.sku || `PRD-${product.id}` },
    { label: lang === 'ta' ? 'பார்கோடு' : 'Barcode', value: product.barcode || '—' },
    { label: lang === 'ta' ? 'வகை' : 'Category', value: categoryName(product.category) || t('shop.houseBrand') },
    { label: lang === 'ta' ? 'பிராண்ட்' : 'Brand', value: brandName(product.brand) || t('shop.houseBrand') },
    { label: t('shop.packUnit'), value: product.unit ? `${product.unit.name || ''} (${unitCode(product.unit)})`.trim() : '—' },
    { label: t('shop.taxGst'), value: `${product.taxRate || 0}%` },
    {
      label: t('shop.availability'),
      value: product.inStock ? t('shop.unitsAvailable', { count: product.availableStock }) : t('shop.outOfStock'),
    },
    {
      label: t('shop.freshness'),
      value: product.nearestExpiryDate ? formatDateIN(product.nearestExpiryDate) : lang === 'ta' ? 'புதிய இருப்பு' : 'Fresh Batch',
    },
  ];

  const tabs = [
    { id: 'detail', label: t('shop.tabDetail') },
    { id: 'pricing', label: t('shop.tabPricing') },
    { id: 'return', label: t('shop.tabReturn') },
    { id: 'delivery', label: t('shop.tabDelivery') },
  ];

  return (
    <main className="flex-1 w-full px-4 sm:px-6 lg:px-8 py-5 sm:py-7 space-y-8">
      {/* Top Breadcrumb Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav className="flex flex-wrap items-center gap-1.5 text-xs" style={{ color: 'var(--color-ink-muted)' }}>
          <Link to={baseShopPath || '/'} className="inline-flex items-center gap-1 font-semibold hover:underline" style={{ color: 'var(--color-ink)' }}>
            <ArrowLeft className="h-3.5 w-3.5" /> {t('shop.backToShop')}
          </Link>
          <ChevronRight className="h-3.5 w-3.5" />
          <span>{categoryName(product.category) || t('shop.houseBrand')}</span>
          <ChevronRight className="h-3.5 w-3.5" />
          <span className="font-semibold truncate max-w-xs sm:max-w-md" style={{ color: 'var(--color-ink)' }}>
            {productName(product)}
          </span>
        </nav>

        <Badge tone={product.inStock ? 'success' : 'danger'}>
          {product.inStock ? t('shop.unitsAvailable', { count: product.availableStock }) : t('shop.outOfStock')}
        </Badge>
      </div>

      {/* Main Product Showcase */}
      <section className="erp-card p-5 sm:p-7 lg:p-9">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 lg:gap-10 items-start">
          {/* Left Column: Main Image Stage + Carousel Dots + Other Variations Strip */}
          <div className="lg:col-span-7 space-y-6">
            <div
              className="relative rounded-2xl border overflow-hidden flex flex-col items-center justify-center min-h-[320px] sm:min-h-[420px] p-6"
              style={{
                backgroundColor: 'var(--color-image-well)',
                borderColor: 'var(--color-border)',
              }}
            >
              {/* Starburst Discount Seal */}
              {discountPct > 0 && (
                <div className="absolute top-4 right-4 z-10">
                  <DiscountStarburst percent={discountPct} />
                </div>
              )}

              {/* Category Pill Top Left */}
              <div className="absolute top-4 left-4 z-10">
                <span
                  className="px-2.5 py-1 rounded-md text-[11px] font-bold uppercase tracking-wider border"
                  style={{
                    backgroundColor: 'var(--color-surface)',
                    borderColor: 'var(--color-border)',
                    color: 'var(--color-ink-muted)',
                  }}
                >
                  {categoryName(product.category) || t('shop.houseBrand')}
                </span>
              </div>

              {/* Slide Views */}
              {activeSlide === 0 && (
                <img
                  src={getProductImageUrl(product)}
                  alt={productName(product)}
                  className={`max-h-72 sm:max-h-80 w-auto object-contain transition-transform duration-300 hover:scale-105 ${
                    !product.inStock ? 'opacity-55 grayscale-[35%]' : ''
                  }`}
                />
              )}

              {activeSlide === 1 && (
                <div className="w-full max-w-md rounded-xl border p-6 space-y-4 text-center" style={{ backgroundColor: 'var(--color-surface)', borderColor: 'var(--color-border)' }}>
                  <ShieldCheck className="h-10 w-10 mx-auto" style={{ color: 'var(--color-success)' }} />
                  <h3 className="font-display font-bold text-lg">
                    {lang === 'ta' ? 'புதிய தரம் & பேட்ச் உறுதி' : 'Batch & Freshness Verification'}
                  </h3>
                  <p className="text-xs leading-relaxed" style={{ color: 'var(--color-ink-muted)' }}>
                    {t('shop.freshGuarantee')}
                  </p>
                  <div className="grid grid-cols-2 gap-2.5 text-xs pt-2">
                    <div className="rounded-lg p-2.5 border" style={{ borderColor: 'var(--color-border)' }}>
                      <div style={{ color: 'var(--color-ink-muted)' }}>{t('shop.freshness')}</div>
                      <div className="font-mono-num font-bold mt-0.5">
                        {product.nearestExpiryDate ? formatDateIN(product.nearestExpiryDate) : 'Fresh Stock'}
                      </div>
                    </div>
                    <div className="rounded-lg p-2.5 border" style={{ borderColor: 'var(--color-border)' }}>
                      <div style={{ color: 'var(--color-ink-muted)' }}>{t('shop.availability')}</div>
                      <div className="font-mono-num font-bold mt-0.5">
                        {product.availableStock} {product.unit ? unitCode(product.unit) : ''}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {activeSlide === 2 && (
                <div className="w-full max-w-md rounded-xl border p-6 space-y-3 text-center" style={{ backgroundColor: 'var(--color-surface)', borderColor: 'var(--color-border)' }}>
                  <Sparkles className="h-10 w-10 mx-auto" style={{ color: 'var(--color-accent-text)' }} />
                  <h3 className="font-display font-bold text-lg">
                    {lang === 'ta' ? 'நேரடி கடை விலை & சேமிப்பு' : 'Counter-Synced Savings'}
                  </h3>
                  <div className="flex items-baseline justify-center gap-3">
                    <span className="font-mono-num text-3xl font-bold">{formatINR(price)}</span>
                    {mrp > price && (
                      <span className="font-mono-num text-base line-through" style={{ color: 'var(--color-ink-muted)' }}>
                        {formatINR(mrp)}
                      </span>
                    )}
                  </div>
                  <div className="text-xs font-semibold" style={{ color: 'var(--color-success)' }}>
                    {savings > 0 ? t('shop.youSave', { amount: formatINR(savings) }) : `GST ${product.taxRate || 0}% Included`}
                  </div>
                  <div className="text-[11px]" style={{ color: 'var(--color-ink-muted)' }}>
                    {lang === 'ta'
                      ? `இந்த பொருளில் ~${loyaltyPtsEstimate} லாயல்டி புள்ளிகள் பெறுங்கள்`
                      : `Earn ~${loyaltyPtsEstimate} loyalty point(s) on this item`}
                  </div>
                </div>
              )}

              {/* Carousel Dots */}
              <div className="flex items-center justify-center gap-2 pt-5">
                {[0, 1, 2].map((idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setActiveSlide(idx)}
                    aria-label={`Slide ${idx + 1}`}
                    className="h-2.5 rounded-full transition-all cursor-pointer"
                    style={{
                      width: activeSlide === idx ? '1.5rem' : '0.625rem',
                      backgroundColor: activeSlide === idx ? 'var(--color-active-bg)' : 'var(--color-border-strong)',
                    }}
                  />
                ))}
              </div>
            </div>

            {/* Other Varieties / Related Products Strip */}
            {relatedProducts.length > 0 && (
              <div className="space-y-3">
                <div className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--color-ink-muted)' }}>
                  {t('shop.otherVariations')}
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2.5">
                  {relatedProducts.map((rel) => (
                    <Link
                      key={rel.id}
                      to={`${baseShopPath}/product/${rel.id}`}
                      className="group rounded-xl border p-2 flex flex-col items-center text-center gap-1.5 transition-all hover:-translate-y-0.5 hover:border-[var(--color-ink)]"
                      style={{
                        backgroundColor: 'var(--color-surface-subtle)',
                        borderColor: 'var(--color-border)',
                      }}
                    >
                      <div
                        className="w-full h-16 rounded-lg overflow-hidden border flex items-center justify-center"
                        style={{ backgroundColor: 'var(--color-image-well)', borderColor: 'var(--color-border)' }}
                      >
                        <img
                          src={getProductImageUrl(rel)}
                          alt={productName(rel)}
                          className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                          loading="lazy"
                        />
                      </div>
                      <span className="text-[11px] font-semibold leading-tight line-clamp-2">
                        {productName(rel)}
                      </span>
                      <span className="font-mono-num text-[11px] font-bold" style={{ color: 'var(--color-accent-text)' }}>
                        {formatINR(rel.sellingPrice)}
                      </span>
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Right Column: Product Header, Price, Description, Selectors, Actions, Delivery */}
          <div className="lg:col-span-5 space-y-5">
            <div className="space-y-2">
              <div className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--color-ink-muted)' }}>
                {categoryName(product.category) || t('shop.houseBrand')} / {brandName(product.brand) || t('shop.houseBrand')}
              </div>

              <div className="font-mono-num text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--color-ink-muted)' }}>
                {t('shop.productCode')}: {product.sku || `PRD-${product.id}`}
              </div>

              <h1 className="font-display text-2xl sm:text-3xl font-bold leading-tight uppercase tracking-tight">
                {productName(product)}
              </h1>

              {/* Price + MRP + Quality Rating */}
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-1">
                <div className="flex items-baseline gap-2.5">
                  <span className="font-mono-num text-2xl font-bold" style={{ color: 'var(--color-ink)' }}>
                    {formatINR(price)}
                  </span>
                  {mrp > price && (
                    <span className="font-mono-num text-base line-through" style={{ color: 'var(--color-ink-muted)' }}>
                      {formatINR(mrp)}
                    </span>
                  )}
                </div>

                {savings > 0 && (
                  <Badge tone="success">
                    {t('shop.youSave', { amount: formatINR(savings) })}
                  </Badge>
                )}

                <div className="flex items-center gap-1 text-xs" style={{ color: 'var(--color-ink-muted)' }}>
                  <div className="flex items-center gap-0.5" style={{ color: 'var(--color-warning)' }}>
                    {[...Array(5)].map((_, i) => (
                      <Star key={i} className="h-3.5 w-3.5 fill-current" />
                    ))}
                  </div>
                  <span className="font-medium ml-1">
                    {lang === 'ta' ? 'கடை உறுதி' : 'Store Verified'}
                  </span>
                </div>
              </div>
            </div>

            <div className="border-t pt-4" style={{ borderColor: 'var(--color-border)' }}>
              <p className="text-sm leading-relaxed" style={{ color: 'var(--color-ink-muted)' }}>
                {product.description || defaultDescription}
              </p>
            </div>

            {/* Pack / Unit & Quantity Selectors */}
            <div className="border-t pt-4 space-y-4" style={{ borderColor: 'var(--color-border)' }}>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider mb-1.5" style={{ color: 'var(--color-ink-muted)' }}>
                    {t('shop.packUnit')}
                  </label>
                  <div
                    className="rounded-lg border px-3 py-2 text-xs font-semibold flex items-center justify-between"
                    style={{
                      backgroundColor: 'var(--color-surface-subtle)',
                      borderColor: 'var(--color-border-strong)',
                    }}
                  >
                    <span>{product.unit ? `${product.unit.name || ''} (${unitCode(product.unit)})`.trim() : 'Standard Pack'}</span>
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--color-success)' }} />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider mb-1.5" style={{ color: 'var(--color-ink-muted)' }}>
                    {t('shop.quantity')}
                  </label>
                  {inCartQty > 0 ? (
                    <div className="pt-0.5">
                      <QuantityStepper
                        quantity={inCartQty}
                        maxStock={product.availableStock}
                        onChange={(qty) => updateQty(product.id, qty)}
                      />
                    </div>
                  ) : (
                    <select
                      disabled={!product.inStock}
                      value={selectedQty}
                      onChange={(e) => setSelectedQty(Number(e.target.value))}
                      className="w-full rounded-lg border px-3 py-2 text-xs font-mono-num font-semibold"
                    >
                      {Array.from(
                        { length: Math.min(10, Math.max(1, Number(product.availableStock || 1))) },
                        (_, idx) => idx + 1
                      ).map((n) => (
                        <option key={n} value={n}>
                          {n}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              </div>

              {/* Primary CTA Row (ADD TO CART + WISHLIST) */}
              <div className="flex flex-col sm:flex-row gap-2.5">
                {inCartQty > 0 ? (
                  <Button
                    size="lg"
                    className="flex-1 uppercase tracking-wide"
                    onClick={() => setCartOpen(true)}
                  >
                    <ShoppingCart className="h-4 w-4" />
                    {t('shop.cart')} ({inCartQty}) · {formatINR(price * inCartQty)}
                  </Button>
                ) : (
                  <Button
                    size="lg"
                    className="flex-1 uppercase tracking-wide"
                    disabled={!product.inStock}
                    onClick={() => addToCart(product, selectedQty)}
                  >
                    <ShoppingCart className="h-4 w-4" />
                    {product.inStock ? t('shop.addToCart') : t('shop.outOfStock')}
                  </Button>
                )}

                <Button
                  size="lg"
                  variant="secondary"
                  onClick={() => toggleWishlist(product)}
                  className="uppercase tracking-wide"
                >
                  <Heart
                    className={`h-4 w-4 ${isWishlisted ? 'fill-current' : ''}`}
                    style={{ color: isWishlisted ? 'var(--color-danger)' : 'currentColor' }}
                  />
                  {isWishlisted ? t('shop.wishlisted') : t('shop.addToWishlist')}
                </Button>
              </div>

              {/* Animated Buy Now Truck Button */}
              <BuyNowTruckButton
                label={t('shop.buyNow')}
                price={formatINR(price * (inCartQty > 0 ? inCartQty : selectedQty))}
                doneLabel={t('shop.buyNowCheckoutDone')}
                eta={t('shop.buyNowEta')}
                disabled={!product.inStock}
                resetAfter={2600}
                onOrder={() => {
                  if (inCartQty === 0) {
                    addToCart(product, selectedQty);
                  }
                }}
                onAnimationComplete={() => setCartOpen(true)}
              />
            </div>

            {/* Delivery & Pickup Estimate Block */}
            <div
              className="border-t pt-4 space-y-2.5 text-xs"
              style={{ borderColor: 'var(--color-border)' }}
            >
              <div className="font-bold uppercase tracking-wider text-[11px]" style={{ color: 'var(--color-ink-muted)' }}>
                {t('shop.deliveryEstimateTitle')}
              </div>
              <p className="leading-relaxed" style={{ color: 'var(--color-ink-muted)' }}>
                {t('shop.deliveryEstimateSub', { hours: storeHours, amount: formatINR(freeThreshold) })}
              </p>
              <div className="flex flex-wrap gap-3 pt-1">
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <Truck className="h-3.5 w-3.5" style={{ color: 'var(--color-accent-text)' }} />
                  {t('shop.delivery')} ({price >= freeThreshold ? t('shop.free') : formatINR(deliveryFee)})
                </span>
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <Store className="h-3.5 w-3.5" style={{ color: 'var(--color-accent-text)' }} />
                  {t('shop.pickup')} ({t('shop.free')})
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Lower Section: 4-Tab Specifications / Pricing / Return / Delivery Bar */}
        <div className="mt-10 pt-4 border-t" style={{ borderColor: 'var(--color-border)' }}>
          <div className="flex flex-wrap gap-2 sm:gap-6 border-b" style={{ borderColor: 'var(--color-border)' }}>
            {tabs.map((tb) => {
              const active = activeTab === tb.id;
              return (
                <button
                  key={tb.id}
                  type="button"
                  onClick={() => setActiveTab(tb.id)}
                  className="pb-3 px-1 text-xs font-bold uppercase tracking-wider border-b-2 -mb-px cursor-pointer transition-colors"
                  style={{
                    borderColor: active ? 'var(--color-active-bg)' : 'transparent',
                    color: active ? 'var(--color-ink)' : 'var(--color-ink-muted)',
                  }}
                >
                  {tb.label}
                </button>
              );
            })}
          </div>

          <div className="pt-5">
            {activeTab === 'detail' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-x-10 gap-y-2 text-xs">
                {specRows.map((row) => (
                  <div
                    key={row.label}
                    className="flex items-center justify-between gap-4 py-2.5 border-b"
                    style={{ borderColor: 'var(--color-border)' }}
                  >
                    <span className="font-medium" style={{ color: 'var(--color-ink-muted)' }}>
                      {row.label}
                    </span>
                    <span className="font-semibold text-right font-mono-num">{row.value}</span>
                  </div>
                ))}
              </div>
            )}

            {activeTab === 'pricing' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                <div className="erp-card-subtle p-4">
                  <div style={{ color: 'var(--color-ink-muted)' }}>MRP</div>
                  <div className="font-mono-num text-lg font-bold mt-1">{formatINR(mrp)}</div>
                </div>
                <div className="erp-card-subtle p-4">
                  <div style={{ color: 'var(--color-ink-muted)' }}>{lang === 'ta' ? 'கடை விலை' : 'Store Selling Price'}</div>
                  <div className="font-mono-num text-lg font-bold mt-1">{formatINR(price)}</div>
                </div>
                <div className="erp-card-subtle p-4">
                  <div style={{ color: 'var(--color-ink-muted)' }}>{lang === 'ta' ? 'மொத்த சேமிப்பு' : 'Instant Customer Savings'}</div>
                  <div className="font-mono-num text-lg font-bold mt-1" style={{ color: 'var(--color-success)' }}>
                    {formatINR(savings)} ({discountPct}%)
                  </div>
                </div>
                <div className="erp-card-subtle p-4">
                  <div style={{ color: 'var(--color-ink-muted)' }}>{t('shop.taxGst')} &amp; {t('shop.loyaltyPts')}</div>
                  <div className="font-mono-num text-lg font-bold mt-1">
                    {product.taxRate || 0}% · +{loyaltyPtsEstimate} pts
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'return' && (
              <div className="erp-card-subtle p-5 text-xs space-y-2 max-w-3xl leading-relaxed">
                <div className="font-semibold text-sm flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4" style={{ color: 'var(--color-success)' }} />
                  {t('shop.tabReturn')}
                </div>
                <p style={{ color: 'var(--color-ink-muted)' }}>{t('shop.returnPolicyText')}</p>
                <p style={{ color: 'var(--color-ink-muted)' }}>{t('shop.freshGuarantee')}</p>
              </div>
            )}

            {activeTab === 'delivery' && (
              <div className="erp-card-subtle p-5 text-xs space-y-2 max-w-3xl leading-relaxed">
                <div className="font-semibold text-sm flex items-center gap-2">
                  <Truck className="h-4 w-4" style={{ color: 'var(--color-accent-text)' }} />
                  {t('shop.tabDelivery')}
                </div>
                <p style={{ color: 'var(--color-ink-muted)' }}>
                  {t('shop.deliveryPolicyText', {
                    hours: storeHours,
                    fee: formatINR(deliveryFee),
                    amount: formatINR(freeThreshold),
                  })}
                </p>
              </div>
            )}
          </div>
        </div>
      </section>
    </main>
  );
}
