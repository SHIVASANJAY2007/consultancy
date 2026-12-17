import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ShoppingCart,
  Search,
  X,
  User,
  LogOut,
  PackageCheck,
  ArrowLeft,
  Sun,
  Moon,
  Clock,
  Truck,
  PhoneCall,
  Lock,
  Briefcase,
} from 'lucide-react';
import { useLanguage } from '../../../contexts/LanguageContext';
import { useTheme } from '../../../contexts/ThemeContext';
import { formatINR } from '../../../utils/formatters';
import { Button } from '../../../components/ui/Button';
import { LanguageToggle } from '../../../components/ui/LanguageToggle';
import { SecretOtpDialModal } from './SecretOtpDialModal';

export function StorefrontHeader({
  store,
  baseShopPath = '',
  freeThreshold,
  storePhoneClean,
  search,
  onSearchChange,
  searchInputRef,
  customer,
  staffUser,
  onOpenAuth,
  onOpenStaffAuth,
  onOpenOrders,
  onSignOut,
  totalCartCount,
  cartSubtotal,
  onOpenCart,
}) {
  const { t, lang } = useLanguage();
  const { theme, toggle: toggleTheme } = useTheme();
  const [secretOpen, setSecretOpen] = useState(false);

  return (
    <header
      className="sticky top-0 z-30 border-b backdrop-blur-md"
      style={{
        backgroundColor: 'var(--color-surface)',
        borderColor: 'var(--color-border)',
      }}
    >
      {/* Top Announcement & Store Status Strip */}
      <div
        className="hidden sm:block border-b text-[11px]"
        style={{
          backgroundColor: 'var(--color-charcoal)',
          color: 'var(--color-charcoal-muted)',
          borderColor: 'var(--color-charcoal-border)',
        }}
      >
        <div className="w-full px-4 sm:px-6 lg:px-8 h-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <span className="inline-flex items-center gap-1.5 text-white font-medium truncate">
              <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse shrink-0" />
              {t('shop.liveSync')}
            </span>
            <span className="hidden md:inline-flex items-center gap-1.5 truncate">
              <Clock className="h-3 w-3 shrink-0" style={{ color: '#E4E1D0' }} />
              {store.operatingHours || 'Open Daily 7:00 AM – 10:00 PM'}
            </span>
            <span className="hidden lg:inline-flex items-center gap-1.5 truncate">
              <Truck className="h-3 w-3 shrink-0" style={{ color: '#E4E1D0' }} />
              {lang === 'ta'
                ? `${formatINR(freeThreshold)}-க்கு மேல் இலவச டெலிவரி`
                : `Free delivery above ${formatINR(freeThreshold)}`}
            </span>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            <a
              href={`https://wa.me/91${storePhoneClean}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 font-semibold hover:underline"
              style={{ color: '#FFFFFF' }}
            >
              <PhoneCall className="h-3 w-3" /> {t('shop.whatsappDesk')}
            </a>
            <Link
              to={staffUser ? getStaffHomeRoute(staffUser) : '/login'}
              className="inline-flex items-center gap-1 font-medium text-white/85 hover:text-white transition-colors"
            >
              <ArrowLeft className="h-3 w-3" />{' '}
              {staffUser ? `${staffUser.roleDisplayName} · ERP` : t('shop.staffErp')}
            </Link>
          </div>
        </div>
      </div>

      {/* Primary Header Row */}
      <div className="w-full px-4 sm:px-6 lg:px-8 py-2.5 flex flex-wrap md:flex-nowrap items-center justify-between gap-3">
        {/* Brand Identity */}
        <Link to={baseShopPath || '/'} className="flex items-center gap-2.5 min-w-0 shrink-0">
          <img
            src="/SMS.png"
            alt={store.storeName || 'Sri Murugan Stores'}
            className="h-10 w-10 rounded-xl object-contain bg-[#FFFAEC] p-0.5 border shrink-0"
            style={{ borderColor: 'var(--color-border)' }}
          />
          <div className="min-w-0">
            <div className="font-display font-bold text-sm sm:text-base leading-tight truncate">
              {store.storeName || 'Sri Murugan Stores'}
            </div>
            <div className="text-[11px] truncate" style={{ color: 'var(--color-ink-muted)' }}>
              {store.tagline || t('shop.badge')}
            </div>
          </div>
        </Link>

        {/* Integrated Search Bar (Desktop center, Mobile full-width second row) */}
        <div className="order-last md:order-none w-full md:flex-1 md:max-w-3xl">
          <div className="relative">
            <Search
              className="h-4 w-4 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              style={{ color: 'var(--color-ink-muted)' }}
            />
            <input
              ref={searchInputRef}
              type="search"
              value={search}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={t('shop.searchPlaceholder')}
              className="w-full rounded-xl border pl-10 pr-9 py-2 text-sm transition-shadow"
              style={{
                backgroundColor: 'var(--color-surface-subtle)',
                color: 'var(--color-ink)',
                borderColor: 'var(--color-border-strong)',
              }}
            />
            {search && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-md hover:bg-black/10 cursor-pointer"
                style={{ color: 'var(--color-ink-muted)' }}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Right Controls */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <LanguageToggle compact />
          <Button
            variant="secondary"
            size="sm"
            onClick={toggleTheme}
            aria-label="Toggle Light/Dark theme"
          >
            {theme === 'dark' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
          </Button>

          {customer ? (
            <div className="flex items-center gap-1.5">
              <Button variant="secondary" size="sm" onClick={onOpenOrders}>
                <PackageCheck className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{customer.fullName?.split(' ')[0] || t('shop.myOrders')}</span>
                <span className="sm:hidden">{t('shop.myOrders')}</span>
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={onSignOut}
                aria-label={t('shop.signOut')}
                title={t('shop.signOut')}
              >
                <LogOut className="h-3.5 w-3.5" />
              </Button>
            </div>
          ) : (
            <Button variant="secondary" size="sm" onClick={onOpenAuth}>
              <User className="h-3.5 w-3.5" />
              <span>{t('shop.signIn')}</span>
            </Button>
          )}

          {/* Staff / Admin ERP Portal Switch */}
          {onOpenStaffAuth && (
            <Button
              variant="secondary"
              size="sm"
              onClick={onOpenStaffAuth}
              title={staffUser ? `Open ${staffUser.roleDisplayName || 'Admin ERP'}` : 'Staff & Owner Portal Sign In'}
            >
              <Briefcase className="h-3.5 w-3.5" />
              <span className="hidden md:inline">
                {staffUser ? staffUser.roleDisplayName || 'Admin ERP' : 'Staff'}
              </span>
            </Button>
          )}

          {/* Secret Lock for Owner & Managers OTP Dial Access */}
          <button
            type="button"
            onClick={() => setSecretOpen(true)}
            aria-label="Store Owner & Manager Access"
            title="Owner & Manager Access"
            className="p-2 rounded-lg border cursor-pointer transition-opacity opacity-75 hover:opacity-100"
            style={{
              borderColor: 'var(--color-border)',
              color: 'var(--color-ink-muted)',
              backgroundColor: 'var(--color-surface)',
            }}
          >
            <Lock className="h-3.5 w-3.5" />
          </button>

          <Button size="sm" onClick={onOpenCart} className="relative">
            <ShoppingCart className="h-3.5 w-3.5" />
            <span>{t('shop.cart')}</span>
            {totalCartCount > 0 && (
              <span
                className="ml-0.5 px-1.5 py-0.5 rounded-md font-mono-num text-[11px] font-bold leading-none"
                style={{
                  backgroundColor: 'var(--color-accent-ink)',
                  color: 'var(--color-accent)',
                }}
              >
                {totalCartCount}
                <span className="hidden lg:inline"> · {formatINR(cartSubtotal)}</span>
              </span>
            )}
          </Button>
        </div>
      </div>
      <SecretOtpDialModal open={secretOpen} onClose={() => setSecretOpen(false)} />
    </header>
  );
}
