import { useState } from 'react';
import {
  PackageCheck,
  Award,
  MapPin,
  RotateCw,
  Plus,
  Truck,
  Store,
  CheckCircle2,
  XCircle,
} from 'lucide-react';
import { useLanguage } from '../../../contexts/LanguageContext';
import { formatINR, formatDateTimeIN } from '../../../utils/formatters';
import { APP_DEFAULTS } from '../../../config/constants';
import { Modal } from '../../../components/ui/Modal';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';

const DELIVERY_STEPS = ['PENDING', 'CONFIRMED', 'PREPARING', 'OUT_FOR_DELIVERY', 'DELIVERED'];
const PICKUP_STEPS = ['PENDING', 'CONFIRMED', 'PREPARING', 'READY_FOR_PICKUP', 'DELIVERED'];

const STEP_LABELS = {
  PENDING: { en: 'Placed', ta: 'பதிவு' },
  CONFIRMED: { en: 'Confirmed', ta: 'உறுதி' },
  PREPARING: { en: 'Packing', ta: 'பேக்கிங்' },
  OUT_FOR_DELIVERY: { en: 'On the Way', ta: 'வழியில்' },
  READY_FOR_PICKUP: { en: 'Ready', ta: 'தயார்' },
  DELIVERED: { en: 'Delivered', ta: 'வழங்கப்பட்டது' },
};

export function AccountOrdersModal({
  open,
  onClose,
  customer,
  orders,
  loadingOrders,
  onRefreshOrders,
  onReorder,
  onSaveAddress,
}) {
  const { t, lang, productName } = useLanguage();
  const [activeTab, setActiveTab] = useState('orders'); // orders | profile
  const [addingAddr, setAddingAddr] = useState(false);
  const [savingAddr, setSavingAddr] = useState(false);
  const [addrForm, setAddrForm] = useState({
    label: 'Home',
    line1: '',
    city: APP_DEFAULTS.defaultCity,
    pincode: '',
  });

  const handleCreateAddress = async (e) => {
    e.preventDefault();
    setSavingAddr(true);
    try {
      await onSaveAddress(addrForm);
      setAddrForm({ label: 'Home', line1: '', city: APP_DEFAULTS.defaultCity, pincode: '' });
      setAddingAddr(false);
    } finally {
      setSavingAddr(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={customer ? customer.fullName : t('shop.myOrders')}
      subtitle={customer ? `${customer.phone}${customer.email ? ` · ${customer.email}` : ''}` : undefined}
      size="lg"
    >
      <div className="space-y-4">
        {/* Loyalty Summary Strip */}
        {customer?.loyaltyAccount && (
          <div
            className="rounded-xl p-4 border flex flex-wrap items-center justify-between gap-3"
            style={{
              backgroundColor: 'var(--color-charcoal)',
              borderColor: 'var(--color-charcoal-border)',
              color: 'var(--color-charcoal-ink)',
            }}
          >
            <div className="flex items-center gap-3">
              <div
                className="h-10 w-10 rounded-xl flex items-center justify-center shrink-0"
                style={{ backgroundColor: '#FFFFFF', color: '#14213D' }}
              >
                <Award className="h-5 w-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-display font-bold text-sm text-white">{t('shop.loyaltyMember')}</span>
                  <Badge tone="accent">{customer.loyaltyAccount.tier}</Badge>
                </div>
                <div className="font-mono-num text-[11px]" style={{ color: 'var(--color-charcoal-muted)' }}>
                  {customer.loyaltyAccount.membershipNo}
                </div>
              </div>
            </div>
            <div className="text-right">
              <div className="font-mono-num text-xl font-bold" style={{ color: '#FFFFFF' }}>
                {customer.loyaltyAccount.pointsBalance}
              </div>
              <div className="text-[11px]" style={{ color: 'var(--color-charcoal-muted)' }}>
                {t('shop.loyaltyPts')}
              </div>
            </div>
          </div>
        )}

        {/* Navigation Tabs */}
        <div
          className="flex items-center justify-between gap-2 border-b pb-2"
          style={{ borderColor: 'var(--color-border)' }}
        >
          <div className="flex items-center gap-2">
            {[
              { id: 'orders', label: t('shop.ordersTab'), Icon: PackageCheck },
              { id: 'profile', label: t('shop.profileTab'), Icon: MapPin },
            ].map(({ id, label, Icon }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setActiveTab(id)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors"
                  style={{
                    backgroundColor: active ? 'var(--color-active-bg)' : 'var(--color-surface-subtle)',
                    color: active ? 'var(--color-active-fg)' : 'var(--color-ink-muted)',
                  }}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {label}
                </button>
              );
            })}
          </div>

          {activeTab === 'orders' && (
            <Button size="sm" variant="ghost" onClick={onRefreshOrders} loading={loadingOrders}>
              <RotateCw className="h-3.5 w-3.5" />
            </Button>
          )}
        </div>

        {/* Tab 1: Orders & Tracking */}
        {activeTab === 'orders' ? (
          orders.length === 0 ? (
            <div className="py-10 text-center space-y-2">
              <PackageCheck className="h-8 w-8 mx-auto" style={{ color: 'var(--color-ink-muted)' }} />
              <div className="font-semibold text-sm">{t('shop.noOrdersYet')}</div>
              <p className="text-xs max-w-sm mx-auto" style={{ color: 'var(--color-ink-muted)' }}>
                {t('shop.noOrdersSub')}
              </p>
            </div>
          ) : (
            <div className="space-y-3 text-xs">
              {orders.map((o) => {
                const steps = o.fulfillmentType === 'PICKUP' ? PICKUP_STEPS : DELIVERY_STEPS;
                const currentIdx = steps.indexOf(o.status);
                const isCancelled = o.status === 'CANCELLED';
                return (
                  <div
                    key={o.id}
                    className="rounded-xl border p-4 space-y-3"
                    style={{ borderColor: 'var(--color-border)', backgroundColor: 'var(--color-surface)' }}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono-num font-bold text-sm">{o.orderNumber}</span>
                        <Badge tone={o.fulfillmentType === 'DELIVERY' ? 'info' : 'neutral'}>
                          {o.fulfillmentType === 'DELIVERY' ? (
                            <span className="inline-flex items-center gap-1"><Truck className="h-3 w-3" /> {t('shop.delivery')}</span>
                          ) : (
                            <span className="inline-flex items-center gap-1"><Store className="h-3 w-3" /> {t('shop.pickup')}</span>
                          )}
                        </Badge>
                      </div>
                      <Badge
                        tone={
                          o.status === 'DELIVERED'
                            ? 'success'
                            : isCancelled
                            ? 'danger'
                            : 'accent'
                        }
                      >
                        {o.status.replace(/_/g, ' ')}
                      </Badge>
                    </div>

                    {/* Visual Progress Tracker */}
                    {isCancelled ? (
                      <div
                        className="rounded-lg px-3 py-2 flex items-center gap-2 text-xs font-medium"
                        style={{ backgroundColor: 'var(--color-danger-soft)', color: 'var(--color-danger)' }}
                      >
                        <XCircle className="h-4 w-4 shrink-0" />
                        {lang === 'ta' ? 'இந்த ஆர்டர் ரத்து செய்யப்பட்டது.' : 'This order was cancelled.'}
                      </div>
                    ) : (
                      <div className="grid grid-cols-5 gap-1.5 pt-1">
                        {steps.map((st, idx) => {
                          const reached = idx <= currentIdx;
                          return (
                            <div key={st} className="space-y-1">
                              <div
                                className="h-1.5 rounded-full transition-colors"
                                style={{
                                  backgroundColor: reached ? 'var(--color-success)' : 'var(--color-border)',
                                }}
                              />
                              <div
                                className="text-[10px] font-medium truncate flex items-center gap-0.5"
                                style={{ color: reached ? 'var(--color-ink)' : 'var(--color-ink-muted)' }}
                              >
                                {reached && <CheckCircle2 className="h-2.5 w-2.5 shrink-0" style={{ color: 'var(--color-success)' }} />}
                                <span className="truncate">{STEP_LABELS[st]?.[lang] || st}</span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2" style={{ color: 'var(--color-ink-muted)' }}>
                      <span>
                        {formatDateTimeIN(o.createdAt)} · {o.paymentMethod} ({o.paymentStatus})
                      </span>
                      {o.deliveryPersonName && (
                        <span className="font-medium" style={{ color: 'var(--color-ink)' }}>
                          {o.deliveryPersonName} {o.deliveryPersonPhone ? `(${o.deliveryPersonPhone})` : ''}
                        </span>
                      )}
                    </div>

                    <div
                      className="pt-2.5 border-t flex flex-wrap items-center justify-between gap-3"
                      style={{ borderColor: 'var(--color-border)' }}
                    >
                      <div className="text-xs flex-1 min-w-[200px]">
                        {(o.items || []).map((i) => `${productName(i.product)} ×${Number(i.quantity)}`).join(', ')}
                      </div>
                      <div className="flex items-center gap-2.5 shrink-0">
                        <span className="font-mono-num font-bold text-sm">{formatINR(o.totalAmount)}</span>
                        <Button size="sm" variant="secondary" onClick={() => onReorder(o)}>
                          <RotateCw className="h-3 w-3" /> {t('shop.reorder')}
                        </Button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )
        ) : (
          /* Tab 2: Saved Addresses */
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--color-ink-muted)' }}>
                {t('shop.savedAddresses')}
              </h4>
              <Button size="sm" variant="secondary" onClick={() => setAddingAddr((v) => !v)}>
                <Plus className="h-3.5 w-3.5" /> {t('shop.addNewAddress')}
              </Button>
            </div>

            {addingAddr && (
              <form
                onSubmit={handleCreateAddress}
                className="rounded-xl border p-3.5 space-y-2.5 text-xs"
                style={{ backgroundColor: 'var(--color-surface-subtle)', borderColor: 'var(--color-border)' }}
              >
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    required
                    minLength={3}
                    placeholder={lang === 'ta' ? 'தெரு / வீட்டு எண் *' : 'Door No. & Street *'}
                    value={addrForm.line1}
                    onChange={(e) => setAddrForm((a) => ({ ...a, line1: e.target.value }))}
                    className="sm:col-span-2 rounded-lg border px-2.5 py-2"
                  />
                  <input
                    required
                    minLength={6}
                    maxLength={10}
                    placeholder={lang === 'ta' ? 'அஞ்சல் குறியீடு *' : 'Pincode *'}
                    value={addrForm.pincode}
                    onChange={(e) => setAddrForm((a) => ({ ...a, pincode: e.target.value }))}
                    className="rounded-lg border px-2.5 py-2 font-mono-num"
                  />
                  <input
                    required
                    minLength={2}
                    placeholder={lang === 'ta' ? 'நகரம் *' : 'City *'}
                    value={addrForm.city}
                    onChange={(e) => setAddrForm((a) => ({ ...a, city: e.target.value }))}
                    className="sm:col-span-2 rounded-lg border px-2.5 py-2"
                  />
                  <input
                    placeholder="Home / Work"
                    value={addrForm.label}
                    onChange={(e) => setAddrForm((a) => ({ ...a, label: e.target.value }))}
                    className="rounded-lg border px-2.5 py-2"
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <Button size="sm" variant="ghost" onClick={() => setAddingAddr(false)}>
                    {t('common.cancel')}
                  </Button>
                  <Button type="submit" size="sm" loading={savingAddr}>
                    {t('shop.saveAddress')}
                  </Button>
                </div>
              </form>
            )}

            {!customer?.addresses?.length ? (
              <div className="rounded-xl border p-6 text-center text-xs" style={{ color: 'var(--color-ink-muted)', borderColor: 'var(--color-border)' }}>
                {lang === 'ta' ? 'சேமிக்கப்பட்ட முகவரிகள் இல்லை.' : 'No saved addresses yet.'}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                {customer.addresses.map((addr) => (
                  <div
                    key={addr.id}
                    className="rounded-xl border p-3.5 space-y-1"
                    style={{ borderColor: 'var(--color-border)', backgroundColor: 'var(--color-surface-subtle)' }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold">{addr.label || 'Home'}</span>
                      {addr.isDefault && <Badge tone="accent">Default</Badge>}
                    </div>
                    <div style={{ color: 'var(--color-ink-muted)' }}>{addr.line1}</div>
                    <div className="font-mono-num" style={{ color: 'var(--color-ink-muted)' }}>
                      {addr.city}{addr.state ? `, ${addr.state}` : ''} - {addr.pincode}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
}
