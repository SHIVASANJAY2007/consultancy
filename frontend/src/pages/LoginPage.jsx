import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Store, ShieldCheck, Sun, Moon, AlertTriangle, PhoneCall, Eye, EyeOff, Lock, User, Briefcase, ArrowLeft } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useCustomerAuth } from '../contexts/CustomerAuthContext';
import { useToast } from '../contexts/ToastContext';
import { useLanguage } from '../contexts/LanguageContext';
import { useTheme } from '../contexts/ThemeContext';
import { getErrorMessage } from '../services/api';
import { Button } from '../components/ui/Button';
import { LanguageToggle } from '../components/ui/LanguageToggle';
import { ADMIN_SUPPORT_CONTACTS, APP_DEFAULTS, DEMO_STAFF_ACCOUNTS, getStaffHomeRoute } from '../config/constants';
import {
  getLockoutState,
  getRemainingAttempts,
  MAX_LOGIN_ATTEMPTS,
  recordFailedLoginAttempt,
  resetLoginLockout,
} from '../utils/authLockout';

export function LoginPage() {
  const { login } = useAuth();
  const { login: customerLogin } = useCustomerAuth();
  const toast = useToast();
  const { t } = useLanguage();
  const { theme, toggle: toggleTheme } = useTheme();
  const navigate = useNavigate();

  const [accountTab, setAccountTab] = useState('staff'); // staff | customer
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [lockState, setLockState] = useState(getLockoutState);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const idTrimmed = email.trim();
    if (idTrimmed.length < 3 || password.length < 4) {
      const next = recordFailedLoginAttempt();
      setLockState(next);
      const left = getRemainingAttempts(next);
      toast.warning(
        next.locked
          ? t('login.lockedTitle')
          : t('login.attemptsRemainingWarning', { count: left })
      );
      return;
    }

    setSubmitting(true);
    try {
      if (accountTab === 'customer') {
        const customer = await customerLogin(idTrimmed, password);
        resetLoginLockout();
        setLockState(getLockoutState());
        toast.success(`Welcome, ${customer.fullName}`);
        navigate('/shop');
      } else {
        const profile = await login(idTrimmed, password);
        resetLoginLockout();
        setLockState(getLockoutState());
        toast.success(`Welcome back, ${profile.fullName}`);
        navigate(getStaffHomeRoute(profile));
      }
    } catch (err) {
      const next = recordFailedLoginAttempt();
      setLockState(next);
      const left = getRemainingAttempts(next);
      if (next.locked) {
        toast.error(t('login.lockedTitle'));
      } else {
        toast.warning(
          `${getErrorMessage(err, 'Invalid ID or password.')} (${left} attempt(s) remaining)`
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  const remaining = getRemainingAttempts(lockState);

  return (
    <div className="min-h-screen lg:h-screen lg:overflow-hidden grid lg:grid-cols-12" style={{ backgroundColor: 'var(--color-bg)' }}>
      {/* Asymmetric left security brief */}
      <div
        className="lg:col-span-5 border-b lg:border-b-0 lg:border-r p-5 sm:p-6 lg:py-5 lg:px-7 flex flex-col justify-between lg:h-full"
        style={{
          backgroundColor: 'var(--color-charcoal)',
          color: 'var(--color-charcoal-ink)',
          borderColor: 'var(--color-charcoal-border)',
        }}
      >
        <div>
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <img
                src="/SMS.png"
                alt="Sri Murugan Stores"
                className="h-11 w-11 rounded-xl object-contain bg-[#FFFAEC] p-0.5 border shrink-0"
                style={{ borderColor: 'var(--color-accent)' }}
              />
              <div>
                <div className="font-display font-bold text-base text-white">{t('common.brandName')}</div>
                <div className="text-xs" style={{ color: 'var(--color-charcoal-muted)' }}>
                  {t('login.tagline')}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <LanguageToggle dark />
              <button
                type="button"
                onClick={toggleTheme}
                className="p-2 rounded-lg border cursor-pointer transition-colors"
                style={{
                  backgroundColor: 'var(--color-charcoal-subtle)',
                  borderColor: 'var(--color-charcoal-border)',
                  color: 'var(--color-charcoal-ink)',
                }}
                aria-label="Toggle Light/Dark theme"
              >
                {theme === 'dark' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
              </button>
            </div>
          </div>

          <h1 className="mt-4 text-xl sm:text-2xl font-bold leading-tight text-white">
            {t('login.headline')}
          </h1>
          <p className="mt-1.5 text-xs leading-relaxed" style={{ color: 'var(--color-charcoal-muted)' }}>
            {t('login.description')}
          </p>
        </div>

        <div className="mt-3 pt-3 border-t space-y-2" style={{ borderColor: 'var(--color-charcoal-border)' }}>
          {APP_DEFAULTS.showDemoHint && (
            <div className="space-y-1.5">
              <div className="text-[10px] font-semibold uppercase tracking-wider" style={{ color: 'var(--color-charcoal-muted)' }}>
                Demo Staff &amp; Owner Access (Password: {APP_DEFAULTS.demoStaffPassword})
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {DEMO_STAFF_ACCOUNTS.map((acc) => (
                  <button
                    key={acc.email}
                    type="button"
                    onClick={() => {
                      setAccountTab('staff');
                      setEmail(acc.email);
                      setPassword(APP_DEFAULTS.demoStaffPassword);
                    }}
                    className="text-left rounded-lg border px-2.5 py-1.5 text-[11px] cursor-pointer transition-opacity hover:opacity-90"
                    style={{
                      backgroundColor: 'var(--color-charcoal-subtle)',
                      borderColor: 'var(--color-charcoal-border)',
                    }}
                  >
                    <div className="font-semibold text-white truncate">{acc.label}</div>
                    <div className="font-mono-num text-[10px] truncate" style={{ color: 'var(--color-charcoal-muted)' }}>
                      {acc.email}
                    </div>
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => {
                    setAccountTab('customer');
                    setEmail(APP_DEFAULTS.demoCustomerPhone);
                    setPassword(APP_DEFAULTS.demoCustomerPassword);
                  }}
                  className="sm:col-span-2 text-left rounded-lg border px-2.5 py-1.5 text-[11px] cursor-pointer transition-opacity hover:opacity-90 flex items-center justify-between"
                  style={{
                    backgroundColor: 'var(--color-charcoal-subtle)',
                    borderColor: 'var(--color-accent)',
                  }}
                >
                  <div>
                    <div className="font-semibold text-white">Customer Storefront Access</div>
                    <div className="font-mono-num text-[10px]" style={{ color: 'var(--color-charcoal-muted)' }}>
                      {APP_DEFAULTS.demoCustomerPhone} · Password: {APP_DEFAULTS.demoCustomerPassword}
                    </div>
                  </div>
                  <Store className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--color-accent)' }} />
                </button>
              </div>
            </div>
          )}

          <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider" style={{ color: '#FFFFFF' }}>
            <ShieldCheck className="h-3.5 w-3.5" />
            {t('login.securityNoticeTitle')}
          </div>
          <div
            className="rounded-xl border p-2.5 text-[11px] leading-snug space-y-1.5"
            style={{
              backgroundColor: 'var(--color-charcoal-subtle)',
              borderColor: 'var(--color-charcoal-border)',
              color: 'var(--color-charcoal-muted)',
            }}
          >
            <p>{t('login.securityNoticeBody')}</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-0.5">
              {ADMIN_SUPPORT_CONTACTS.map((c) => (
                <a
                  key={c.phone}
                  href={c.href}
                  className="inline-flex items-center gap-1.5 font-mono-num font-bold hover:underline"
                  style={{ color: '#FFFFFF' }}
                >
                  <PhoneCall className="h-3 w-3 shrink-0" />
                  <span>{c.phone}</span>
                </a>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Right Secure Login Panel (Sri Murugan Stores Glassy Lemon/Obsidian Card) */}
      <div className="lg:col-span-7 glassy-login-bg flex items-center justify-center p-4 sm:p-6">
        <div className="glassy-chamfer-card w-full max-w-md p-6 sm:p-8 space-y-4">
          {/* Role-Based Portal Switcher: Owner & Managers vs Customer */}
          <div
            className="grid grid-cols-2 p-1 rounded-xl border gap-1"
            style={{ backgroundColor: 'rgba(255,255,255,0.06)', borderColor: 'rgba(148,197,255,0.2)' }}
          >
            <button
              type="button"
              onClick={() => {
                setAccountTab('staff');
                setEmail('');
                setPassword('');
              }}
              className="py-1.5 px-2 rounded-lg text-xs font-semibold cursor-pointer inline-flex items-center justify-center gap-1.5 transition-colors"
              style={{
                backgroundColor: accountTab === 'staff' ? '#38BDF8' : 'transparent',
                color: accountTab === 'staff' ? '#070B13' : '#CBD5E1',
              }}
            >
              <Briefcase className="h-3.5 w-3.5" />
              Owner &amp; Managers
            </button>
            <button
              type="button"
              onClick={() => {
                setAccountTab('customer');
                setEmail('');
                setPassword('');
              }}
              className="py-1.5 px-2 rounded-lg text-xs font-semibold cursor-pointer inline-flex items-center justify-center gap-1.5 transition-colors"
              style={{
                backgroundColor: accountTab === 'customer' ? '#38BDF8' : 'transparent',
                color: accountTab === 'customer' ? '#070B13' : '#CBD5E1',
              }}
            >
              <User className="h-3.5 w-3.5" />
              Customer Storefront
            </button>
          </div>

          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-xl font-bold text-white">
                {accountTab === 'customer' ? 'Customer Storefront Sign In' : t('login.signInTitle')}
              </h2>
              <p className="text-xs mt-1 text-slate-300">
                {accountTab === 'customer'
                  ? 'Enter your registered phone or email and password to access the store.'
                  : t('login.signInSub')}
              </p>
            </div>
            <div
              className="h-9 w-9 rounded-lg flex items-center justify-center shrink-0 border"
              style={{ backgroundColor: 'rgba(56,189,248,0.14)', borderColor: 'rgba(56,189,248,0.35)', color: '#38BDF8' }}
            >
              <Lock className="h-4 w-4" />
            </div>
          </div>

          {lockState.failedAttempts > 0 && !lockState.locked && (
            <div
              className="rounded-xl border p-3 flex items-start gap-2.5 text-xs"
              style={{
                backgroundColor: 'var(--color-warning-soft)',
                borderColor: 'var(--color-warning)',
                color: 'var(--color-ink)',
              }}
              role="alert"
            >
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" style={{ color: 'var(--color-warning)' }} />
              <div className="space-y-0.5">
                <div className="font-bold" style={{ color: 'var(--color-warning)' }}>
                  Security Warning ({lockState.failedAttempts}/{MAX_LOGIN_ATTEMPTS} failed)
                </div>
                <div>{t('login.attemptsRemainingWarning', { count: remaining })}</div>
              </div>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4" autoComplete="off">
            <div>
              <label htmlFor="login-email" className="block text-xs font-medium mb-1">
                {accountTab === 'customer' ? 'Phone Number or Email' : t('login.emailLabel')} *
              </label>
              <input
                id="login-email"
                type="text"
                required
                autoComplete="off"
                placeholder={accountTab === 'customer' ? '9894010001 or customer@email.com' : 'EMP-001 or staff@srimurugan.in'}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-md border px-3 py-2 text-sm font-mono-num"
                style={{ borderColor: 'var(--color-border-strong)', backgroundColor: 'var(--color-surface)' }}
              />
            </div>

            <div>
              <label htmlFor="login-password" className="block text-xs font-medium mb-1">
                {t('login.passwordLabel')} *
              </label>
              <div className="relative">
                <input
                  id="login-password"
                  type={showPass ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-md border pl-3 pr-10 py-2 text-sm"
                  style={{ borderColor: 'var(--color-border-strong)', backgroundColor: 'var(--color-surface)' }}
                />
                <button
                  type="button"
                  onClick={() => setShowPass((v) => !v)}
                  aria-label={showPass ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 cursor-pointer"
                  style={{ color: 'var(--color-ink-muted)' }}
                >
                  {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <Button
              type="submit"
              loading={submitting}
              className="w-full font-bold"
              size="lg"
              style={{
                background: 'linear-gradient(135deg, #38BDF8 0%, #0EA5E9 100%)',
                color: '#070B13',
                borderColor: '#38BDF8',
              }}
            >
              {t('login.signInBtn')}
            </Button>
          </form>

          <div
            className="rounded-lg border p-3 text-[11px] space-y-1 text-slate-300"
            style={{
              backgroundColor: 'rgba(255,255,255,0.05)',
              borderColor: 'rgba(148,197,255,0.2)',
            }}
          >
            <div className="font-semibold text-white">
              {t('shop.needIdTitle')}
            </div>
            <div>{t('shop.needIdBody')}</div>
            <div className="pt-1.5 border-t border-white/10">
              <Link to="/" className="inline-flex items-center gap-1.5 font-semibold text-sky-300 hover:text-sky-200">
                <ArrowLeft className="h-3.5 w-3.5" />
                Back to Customer Storefront
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
