import { useEffect, useRef, useState } from 'react';
import {
  X,
  ShoppingBag,
  Trash2,
  Truck,
  Store,
  Banknote,
  Building2,
  CheckCircle2,
  MapPin,
  Sparkles,
  PackageCheck,
} from 'lucide-react';
import { useLanguage } from '../../../contexts/LanguageContext';
import { formatINR } from '../../../utils/formatters';
import { getProductImageUrl } from '../../../utils/productImages';
import { Button } from '../../../components/ui/Button';
import { QuantityStepper } from './QuantityStepper';
import { BuyNowTruckButton } from './BuyNowTruckButton';

export function CartDrawer({
  open,
  onClose,
  cart,
  cartSummary,
  freeThreshold,
  onUpdateQty,
  onClearCart,
  fulfillmentType,
  onFulfillmentChange,
  paymentMethod,
  onPaymentMethodChange,
  customer,
  addressId,
  onAddressIdChange,
  newAddress,
  onNewAddressChange,
  orderNotes,
  onOrderNotesChange,
  placingOrder,
  onPlaceOrder,
  onFinalizePlacedOrder,
  onRequireAuth,
  lastPlacedOrder,
  onClearPlacedOrder,
  onTrackOrder,
}) {
  const { t, lang, productName } = useLanguage();
  const formRef = useRef(null);
  const pendingOrderRef = useRef(null);
  const [pendingOrderNumber, setPendingOrderNumber] = useState('');

  useEffect(() => {
    if (!open && pendingOrderRef.current) {
      onFinalizePlacedOrder(pendingOrderRef.current);
      pendingOrderRef.current = null;
      setPendingOrderNumber('');
    }
  }, [open, onFinalizePlacedOrder]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const progressPct =
    freeThreshold > 0 ? Math.min(100, Math.round((cartSummary.subtotal / freeThreshold) * 100)) : 100;
  const totalCount = cart.reduce((s, c) => s + c.quantity, 0);

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label={t('shop.yourCart')}>
      {/* Backdrop */}
      <div
        className="fixed inset-0 transition-opacity"
        style={{ backgroundColor: 'rgba(32, 56, 80, 0.52)' }}
        onClick={onClose}
      />

      {/* Drawer Panel */}
      <aside
        className="relative z-10 w-full max-w-md h-full flex flex-col border-l"
        style={{
          backgroundColor: 'var(--color-surface)',
          borderColor: 'var(--color-border)',
          boxShadow: 'var(--shadow-3)',
        }}
      >
        {/* Drawer Header */}
        <div
          className="px-5 py-4 border-b flex items-center justify-between gap-3 shrink-0"
          style={{ borderColor: 'var(--color-border)' }}
        >
          <div className="flex items-center gap-2.5">
            <div
              className="h-9 w-9 rounded-xl flex items-center justify-center"
              style={{ backgroundColor: 'var(--color-accent)', color: 'var(--color-accent-ink)' }}
            >
              <ShoppingBag className="h-4 w-4" />
            </div>
            <div>
              <h2 className="font-display font-bold text-base">{t('shop.yourCart')}</h2>
              <p className="text-[11px]" style={{ color: 'var(--color-ink-muted)' }}>
                {totalCount} {lang === 'ta' ? 'பொருட்கள்' : totalCount === 1 ? 'item' : 'items'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {cart.length > 0 && !lastPlacedOrder && (
              <button
                type="button"
                onClick={onClearCart}
                className="text-xs font-semibold px-2 py-1 rounded-md hover:bg-[var(--color-surface-hover)] cursor-pointer"
                style={{ color: 'var(--color-danger)' }}
              >
                {t('shop.clearCart')}
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close cart"
              className="rounded-lg p-1.5 hover:bg-[var(--color-surface-hover)] cursor-pointer"
              style={{ color: 'var(--color-ink-muted)' }}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Order Success Confirmation State */}
        {lastPlacedOrder ? (
          <div className="flex-1 overflow-y-auto p-6 flex flex-col items-center justify-center text-center space-y-4">
            <div
              className="h-16 w-16 rounded-2xl flex items-center justify-center"
              style={{ backgroundColor: 'var(--color-success-soft)', color: 'var(--color-success)' }}
            >
              <CheckCircle2 className="h-9 w-9" />
            </div>
            <div className="space-y-1.5">
              <h3 className="font-display font-bold text-xl">{t('shop.orderSuccessTitle')}</h3>
              <p className="text-xs max-w-xs mx-auto" style={{ color: 'var(--color-ink-muted)' }}>
                {t('shop.orderSuccessSub', { orderNumber: lastPlacedOrder.orderNumber })}
              </p>
            </div>
            <div
              className="w-full rounded-xl border p-4 text-xs space-y-2 text-left"
              style={{ backgroundColor: 'var(--color-surface-subtle)', borderColor: 'var(--color-border)' }}
            >
              <div className="flex justify-between">
                <span style={{ color: 'var(--color-ink-muted)' }}>Order No.</span>
                <span className="font-mono-num font-bold">{lastPlacedOrder.orderNumber}</span>
              </div>
              <div className="flex justify-between">
                <span style={{ color: 'var(--color-ink-muted)' }}>Fulfillment</span>
                <span className="font-semibold">{lastPlacedOrder.fulfillmentType}</span>
              </div>
              <div className="flex justify-between">
                <span style={{ color: 'var(--color-ink-muted)' }}>{t('common.total')}</span>
                <span className="font-mono-num font-bold text-sm">{formatINR(lastPlacedOrder.totalAmount)}</span>
              </div>
            </div>
            <div className="w-full space-y-2 pt-2">
              <Button
                className="w-full"
                onClick={() => {
                  onClearPlacedOrder();
                  onClose();
                  onTrackOrder();
                }}
              >
                <PackageCheck className="h-4 w-4" /> {t('shop.trackOrder')}
              </Button>
              <Button
                variant="secondary"
                className="w-full"
                onClick={() => {
                  onClearPlacedOrder();
                  onClose();
                }}
              >
                {t('shop.continueShopping')}
              </Button>
            </div>
          </div>
        ) : cart.length === 0 ? (
          /* Empty Cart State */
          <div className="flex-1 p-6 flex flex-col items-center justify-center text-center space-y-3">
            <div
              className="h-14 w-14 rounded-2xl flex items-center justify-center border"
              style={{
                backgroundColor: 'var(--color-surface-subtle)',
                borderColor: 'var(--color-border)',
                color: 'var(--color-ink-muted)',
              }}
            >
              <ShoppingBag className="h-6 w-6" />
            </div>
            <h3 className="font-display font-bold text-base">{t('shop.emptyCart')}</h3>
            <p className="text-xs max-w-xs" style={{ color: 'var(--color-ink-muted)' }}>
              {t('shop.emptyCartSub')}
            </p>
            <Button size="sm" onClick={onClose}>
              {t('shop.browseCatalog')}
            </Button>
          </div>
        ) : (
          /* Active Cart + Checkout Form */
          <form
            ref={formRef}
            onSubmit={(e) => {
              e.preventDefault();
              onPlaceOrder(false).catch(() => {});
            }}
            className="flex-1 flex flex-col min-h-0"
          >
            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              {/* Free Delivery Progress Bar */}
              {fulfillmentType === 'DELIVERY' && (
                <div
                  className="rounded-xl p-3 border space-y-2"
                  style={{
                    backgroundColor:
                      cartSummary.remainingForFreeDelivery === 0
                        ? 'var(--color-success-soft)'
                        : 'var(--color-accent-soft)',
                    borderColor:
                      cartSummary.remainingForFreeDelivery === 0 ? 'var(--color-success)' : 'var(--color-accent)',
                  }}
                >
                  <div className="flex items-center gap-2 text-xs font-semibold">
                    <Truck
                      className="h-4 w-4 shrink-0"
                      style={{
                        color:
                          cartSummary.remainingForFreeDelivery === 0
                            ? 'var(--color-success)'
                            : 'var(--color-accent-text)',
                      }}
                    />
                    <span
                      style={{
                        color:
                          cartSummary.remainingForFreeDelivery === 0 ? 'var(--color-success)' : 'var(--color-ink)',
                      }}
                    >
                      {cartSummary.remainingForFreeDelivery === 0
                        ? t('shop.freeDeliveryUnlocked', { amount: formatINR(freeThreshold) })
                        : t('shop.freeDeliveryRemaining', { amount: formatINR(cartSummary.remainingForFreeDelivery) })}
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full overflow-hidden bg-black/10">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${progressPct}%`,
                        backgroundColor:
                          cartSummary.remainingForFreeDelivery === 0
                            ? 'var(--color-success)'
                            : 'var(--color-charcoal)',
                      }}
                    />
                  </div>
                </div>
              )}

              {/* Cart Items List */}
              <div className="divide-y rounded-xl border" style={{ borderColor: 'var(--color-border)' }}>
                {cart.map(({ product, quantity }) => {
                  const lineTotal = quantity * Number(product.sellingPrice || 0);
                  return (
                    <div key={product.id} className="p-3 flex items-center gap-3">
                      <img
                        src={getProductImageUrl(product)}
                        alt={productName(product)}
                        className="w-12 h-12 rounded-lg object-cover border shrink-0"
                        style={{ backgroundColor: 'var(--color-image-well)', borderColor: 'var(--color-border)' }}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="font-semibold text-xs leading-snug truncate">{productName(product)}</div>
                        <div className="font-mono-num text-[11px] mt-0.5" style={{ color: 'var(--color-ink-muted)' }}>
                          {formatINR(product.sellingPrice)} × {quantity} ={' '}
                          <span className="font-bold" style={{ color: 'var(--color-ink)' }}>
                            {formatINR(lineTotal)}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <QuantityStepper
                          size="sm"
                          quantity={quantity}
                          maxStock={product.availableStock}
                          onChange={(qty) => onUpdateQty(product.id, qty)}
                        />
                        <button
                          type="button"
                          onClick={() => onUpdateQty(product.id, 0)}
                          aria-label="Remove item"
                          className="p-1.5 rounded-md hover:bg-[var(--color-surface-hover)] cursor-pointer"
                          style={{ color: 'var(--color-ink-muted)' }}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Fulfillment Selector */}
              <div className="space-y-2">
                <div className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--color-ink-muted)' }}>
                  {lang === 'ta' ? 'பெறும் முறை' : 'Fulfillment Method'}
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  {[
                    { id: 'DELIVERY', label: t('shop.delivery'), desc: t('shop.deliveryDesc'), Icon: Truck },
                    { id: 'PICKUP', label: t('shop.pickup'), desc: t('shop.pickupDesc'), Icon: Store },
                  ].map(({ id, label, desc, Icon }) => {
                    const active = fulfillmentType === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => onFulfillmentChange(id)}
                        className="rounded-xl border p-3 text-left cursor-pointer transition-all"
                        style={{
                          backgroundColor: active ? 'var(--color-active-bg)' : 'var(--color-surface-subtle)',
                          color: active ? 'var(--color-active-fg)' : 'var(--color-ink)',
                          borderColor: active ? 'var(--color-active-border)' : 'var(--color-border)',
                        }}
                      >
                        <div className="flex items-center gap-2 font-semibold text-xs">
                          <Icon className="h-4 w-4 shrink-0" />
                          <span>{label}</span>
                        </div>
                        <div
                          className="text-[10px] mt-1"
                          style={{ color: active ? 'var(--color-active-ink)' : 'var(--color-ink-muted)', opacity: active ? 0.85 : 1 }}
                        >
                          {desc}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Delivery Address */}
              {fulfillmentType === 'DELIVERY' && (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-semibold uppercase tracking-wider flex items-center gap-1.5" style={{ color: 'var(--color-ink-muted)' }}>
                      <MapPin className="h-3.5 w-3.5" /> {t('shop.deliveryAddress')}
                    </label>
                    {customer?.addresses?.length > 0 && addressId && (
                      <button
                        type="button"
                        onClick={() => onAddressIdChange('')}
                        className="text-[11px] font-semibold hover:underline cursor-pointer"
                        style={{ color: 'var(--color-accent-text)' }}
                      >
                        {t('shop.addNewAddress')}
                      </button>
                    )}
                  </div>

                  {customer?.addresses?.length > 0 && (
                    <select
                      value={addressId}
                      onChange={(e) => onAddressIdChange(e.target.value)}
                      className="w-full rounded-lg border px-3 py-2 text-xs"
                      style={{ borderColor: 'var(--color-border-strong)', backgroundColor: 'var(--color-surface)' }}
                    >
                      {customer.addresses.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.label}: {a.line1}, {a.city} - {a.pincode}
                        </option>
                      ))}
                      <option value="">{t('shop.addNewAddress')}</option>
                    </select>
                  )}

                  {!addressId && (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                      <input
                        required
                        minLength={3}
                        placeholder={lang === 'ta' ? 'தெரு / வீட்டு எண் *' : 'Door No. & Street *'}
                        value={newAddress.line1}
                        onChange={(e) => onNewAddressChange((a) => ({ ...a, line1: e.target.value }))}
                        className="sm:col-span-2 rounded-lg border px-2.5 py-2"
                      />
                      <input
                        required
                        minLength={6}
                        maxLength={10}
                        placeholder={lang === 'ta' ? 'அஞ்சல் குறியீடு *' : 'Pincode *'}
                        value={newAddress.pincode}
                        onChange={(e) => onNewAddressChange((a) => ({ ...a, pincode: e.target.value }))}
                        className="rounded-lg border px-2.5 py-2 font-mono-num"
                      />
                      <input
                        required
                        minLength={2}
                        placeholder={lang === 'ta' ? 'நகரம் *' : 'City *'}
                        value={newAddress.city}
                        onChange={(e) => onNewAddressChange((a) => ({ ...a, city: e.target.value }))}
                        className="sm:col-span-2 rounded-lg border px-2.5 py-2"
                      />
                      <input
                        placeholder={lang === 'ta' ? 'பெயர் (வீடு/அலுவலகம்)' : 'Label (Home)'}
                        value={newAddress.label || ''}
                        onChange={(e) => onNewAddressChange((a) => ({ ...a, label: e.target.value }))}
                        className="rounded-lg border px-2.5 py-2"
                      />
                    </div>
                  )}
                </div>
              )}

              {/* Payment Method Cards */}
              <div className="space-y-2">
                <div className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--color-ink-muted)' }}>
                  {lang === 'ta' ? 'கட்டண முறை' : 'Payment Option'}
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  {[
                    { id: 'COD', label: t('shop.cod'), desc: t('shop.codDesc'), Icon: Banknote },
                    { id: 'PAY_AT_STORE', label: t('shop.payAtStore'), desc: t('shop.payAtStoreDesc'), Icon: Building2 },
                  ].map(({ id, label, desc, Icon }) => {
                    const active = paymentMethod === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => onPaymentMethodChange(id)}
                        className="rounded-xl border p-2.5 text-left cursor-pointer transition-all"
                        style={{
                          backgroundColor: active ? 'var(--color-surface-subtle)' : 'transparent',
                          borderColor: active ? 'var(--color-ink)' : 'var(--color-border)',
                        }}
                      >
                        <div className="flex items-center gap-1.5 font-semibold text-xs">
                          <Icon className="h-3.5 w-3.5 shrink-0" />
                          <span className="truncate">{label}</span>
                        </div>
                        <div className="text-[10px] mt-0.5 truncate" style={{ color: 'var(--color-ink-muted)' }}>
                          {desc}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Optional Order Note */}
              <div className="space-y-1.5">
                <label className="block text-xs font-medium" style={{ color: 'var(--color-ink-muted)' }}>
                  {t('shop.orderNotes')}
                </label>
                <input
                  type="text"
                  maxLength={300}
                  value={orderNotes}
                  onChange={(e) => onOrderNotesChange(e.target.value)}
                  placeholder={t('shop.orderNotesPlaceholder')}
                  className="w-full rounded-lg border px-3 py-2 text-xs"
                />
              </div>
            </div>

            {/* Sticky Bill Summary & Place Order Footer */}
            <div
              className="p-5 border-t space-y-3 shrink-0"
              style={{
                backgroundColor: 'var(--color-surface-subtle)',
                borderColor: 'var(--color-border)',
              }}
            >
              {cartSummary.totalSavings > 0 && (
                <div
                  className="rounded-lg px-3 py-1.5 flex items-center justify-between text-xs font-semibold"
                  style={{ backgroundColor: 'var(--color-success-soft)', color: 'var(--color-success)' }}
                >
                  <span className="inline-flex items-center gap-1.5">
                    <Sparkles className="h-3.5 w-3.5" /> {t('shop.totalSavings')}
                  </span>
                  <span className="font-mono-num">{formatINR(cartSummary.totalSavings)}</span>
                </div>
              )}

              <div className="space-y-1 text-xs">
                <div className="flex justify-between">
                  <span style={{ color: 'var(--color-ink-muted)' }}>{t('billing.subtotal')}</span>
                  <span className="font-mono-num">{formatINR(cartSummary.subtotal)}</span>
                </div>
                <div className="flex justify-between">
                  <span style={{ color: 'var(--color-ink-muted)' }}>{t('billing.gstTax')}</span>
                  <span className="font-mono-num">{formatINR(cartSummary.tax)}</span>
                </div>
                <div className="flex justify-between">
                  <span style={{ color: 'var(--color-ink-muted)' }}>{t('shop.deliveryFee')}</span>
                  <span className="font-mono-num font-semibold" style={{ color: cartSummary.fee === 0 ? 'var(--color-success)' : 'var(--color-ink)' }}>
                    {cartSummary.fee === 0 ? t('shop.free') : formatINR(cartSummary.fee)}
                  </span>
                </div>
                <div className="flex justify-between font-bold text-sm pt-2 border-t" style={{ borderColor: 'var(--color-border)' }}>
                  <span>{t('common.total')}</span>
                  <span className="font-mono-num text-base">{formatINR(cartSummary.total)}</span>
                </div>
              </div>

              {customer ? (
                <BuyNowTruckButton
                  label={t('shop.placeOrder')}
                  price={formatINR(cartSummary.total)}
                  doneLabel={t('shop.buyNowDone')}
                  eta={t('shop.buyNowEta')}
                  orderNumber={pendingOrderNumber}
                  disabled={placingOrder}
                  resetAfter={2500}
                  onOrder={async () => {
                    if (!formRef.current?.reportValidity()) {
                      throw new Error('VALIDATION');
                    }
                    const created = await onPlaceOrder(true);
                    pendingOrderRef.current = created;
                    setPendingOrderNumber(created?.orderNumber || '');
                    return created;
                  }}
                  onAnimationComplete={() => {
                    if (pendingOrderRef.current) {
                      onFinalizePlacedOrder(pendingOrderRef.current);
                      pendingOrderRef.current = null;
                      setPendingOrderNumber('');
                    }
                  }}
                />
              ) : (
                <Button type="button" size="lg" className="w-full" onClick={onRequireAuth}>
                  {t('shop.signInToOrder')}
                </Button>
              )}
            </div>
          </form>
        )}
      </aside>
    </div>
  );
}
