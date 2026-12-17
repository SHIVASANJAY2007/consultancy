import { Link } from 'react-router-dom';
import { MapPin, Phone, Clock, PhoneCall, ArrowRight } from 'lucide-react';
import { useLanguage } from '../../../contexts/LanguageContext';
import { formatINR } from '../../../utils/formatters';

export function StorefrontFooter({ store, freeThreshold, storePhoneClean, onOpenOrders, onOpenCart }) {
  const { t, lang } = useLanguage();

  return (
    <footer
      className="mt-12 border-t"
      style={{
        backgroundColor: 'var(--color-surface)',
        borderColor: 'var(--color-border)',
      }}
    >
      <div className="w-full px-4 sm:px-6 lg:px-8 py-8 grid grid-cols-1 md:grid-cols-12 gap-6 text-xs">
        <div className="md:col-span-5 space-y-2.5">
          <div className="flex items-center gap-2.5">
            <img
              src="/SMS.png"
              alt={store.storeName || 'Sri Murugan Stores'}
              className="h-9 w-9 rounded-lg object-contain bg-[#FFFAEC] p-0.5 border"
              style={{ borderColor: 'var(--color-border)' }}
            />
            <div>
              <div className="font-display font-bold text-sm">
                {store.storeName || 'Sri Murugan Stores'}
              </div>
              <div style={{ color: 'var(--color-ink-muted)' }}>
                {store.tagline || t('shop.badge')}
              </div>
            </div>
          </div>
          <p className="leading-relaxed max-w-md" style={{ color: 'var(--color-ink-muted)' }}>
            {t('shop.heroSub', { amount: formatINR(freeThreshold) })}
          </p>
          {store.gstin && (
            <div className="font-mono-num text-[11px]" style={{ color: 'var(--color-ink-muted)' }}>
              GSTIN: {store.gstin}
            </div>
          )}
        </div>

        <div className="md:col-span-4 space-y-2">
          <div className="font-semibold uppercase tracking-wider text-[11px]" style={{ color: 'var(--color-ink-muted)' }}>
            {t('shop.storeInfoTitle')}
          </div>
          <div className="flex items-start gap-2" style={{ color: 'var(--color-ink-muted)' }}>
            <MapPin className="h-3.5 w-3.5 mt-0.5 shrink-0" />
            <span>{store.address || '116/106, UDUMALAI ROAD, DHARAPURAM'}</span>
          </div>
          <div className="flex items-center gap-2" style={{ color: 'var(--color-ink-muted)' }}>
            <Clock className="h-3.5 w-3.5 shrink-0" />
            <span>{store.operatingHours || 'Open Daily 7:00 AM – 10:00 PM'}</span>
          </div>
          <div className="flex items-center gap-2 font-mono-num" style={{ color: 'var(--color-ink-muted)' }}>
            <Phone className="h-3.5 w-3.5 shrink-0" />
            <span>{store.phone || '+91 98422 54321'}</span>
          </div>
        </div>

        <div className="md:col-span-3 space-y-2">
          <div className="font-semibold uppercase tracking-wider text-[11px]" style={{ color: 'var(--color-ink-muted)' }}>
            {t('shop.quickLinks')}
          </div>
          <div className="flex flex-col items-start gap-1.5">
            <button type="button" onClick={onOpenCart} className="hover:underline cursor-pointer">
              {t('shop.yourCart')}
            </button>
            <button type="button" onClick={onOpenOrders} className="hover:underline cursor-pointer">
              {t('shop.myOrders')}
            </button>
            <a
              href={`https://wa.me/91${storePhoneClean}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 font-semibold hover:underline"
              style={{ color: 'var(--color-success)' }}
            >
              <PhoneCall className="h-3 w-3" /> {t('shop.whatsappDesk')}
            </a>
            <Link to="/login" className="inline-flex items-center gap-1 hover:underline" style={{ color: 'var(--color-ink-muted)' }}>
              {t('shop.staffErp')} <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
        </div>
      </div>

      <div
        className="border-t py-3 text-center text-[11px]"
        style={{ borderColor: 'var(--color-border)', color: 'var(--color-ink-muted)' }}
      >
        © {new Date().getFullYear()} {store.storeName || 'Sri Murugan Stores'} ·{' '}
        {lang === 'ta' ? 'நேரடி கடை ERP & ஆன்லைன் ஸ்டோர்' : 'Integrated Retail POS & Online Storefront'}
      </div>
    </footer>
  );
}
