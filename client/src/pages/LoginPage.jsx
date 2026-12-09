import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { Store, ShieldCheck } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { useLanguage } from '../contexts/LanguageContext';
import { getErrorMessage } from '../services/api';
import { Button } from '../components/ui/Button';
import { LanguageToggle } from '../components/ui/LanguageToggle';

const DEMO_ACCOUNTS = [
  { label: 'Super Admin / Owner', email: 'owner@srimurugan.in' },
  { label: 'Store Manager', email: 'manager@srimurugan.in' },
  { label: 'Cashier', email: 'cashier@srimurugan.in' },
  { label: 'Inventory Manager', email: 'inventory@srimurugan.in' },
];

export function LoginPage() {
  const { login } = useAuth();
  const toast = useToast();
  const { t } = useLanguage();
  const navigate = useNavigate();

  const [email, setEmail] = useState('owner@srimurugan.in');
  const [password, setPassword] = useState('Password@123');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const profile = await login(email, password);
      toast.success(`Welcome back, ${profile.fullName}`);
      navigate(profile.role === 'CASHIER' ? '/billing' : '/');
    } catch (err) {
      toast.error(getErrorMessage(err, 'Sign in failed'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-12" style={{ backgroundColor: 'var(--color-bg)' }}>
      {/* Asymmetric left operational brief */}
      <div
        className="lg:col-span-5 border-b lg:border-b-0 lg:border-r p-8 sm:p-12 flex flex-col justify-between"
        style={{ backgroundColor: 'var(--color-ink)', color: '#FFFFFF', borderColor: '#232329' }}
      >
        <div>
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div
                className="h-10 w-10 rounded-xl flex items-center justify-center font-display font-bold text-sm"
                style={{ backgroundColor: 'var(--color-accent)', color: 'var(--color-ink)' }}
              >
                SM
              </div>
              <div>
                <div className="font-display font-bold text-base text-white">{t('common.brandName')}</div>
                <div className="text-xs text-stone-400">
                  {t('login.tagline')}
                </div>
              </div>
            </div>
            <LanguageToggle dark />
          </div>

          <h1 className="mt-10 text-2xl sm:text-3xl font-bold leading-tight text-white">
            {t('login.headline')}
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-stone-300">
            {t('login.description')}
          </p>
        </div>

        <div className="mt-8 pt-6 border-t space-y-3 border-white/15">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-stone-300">
            <ShieldCheck className="h-4 w-4" style={{ color: 'var(--color-accent)' }} />
            {t('login.demoHeading')}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {DEMO_ACCOUNTS.map((acc) => (
              <button
                key={acc.email}
                type="button"
                onClick={() => {
                  setEmail(acc.email);
                  setPassword('Password@123');
                }}
                className="text-left rounded-lg border px-3 py-2 text-xs hover:bg-white/10 cursor-pointer border-white/15 bg-white/5"
              >
                <div className="font-semibold text-white">{acc.label}</div>
                <div className="font-mono-num text-[11px] text-stone-300">
                  {acc.email}
                </div>
              </button>
            ))}
          </div>
          <Link
            to="/shop"
            className="inline-flex items-center gap-1.5 text-xs font-semibold hover:underline pt-1"
            style={{ color: 'var(--color-accent)' }}
          >
            <Store className="h-3.5 w-3.5" /> {t('login.storefrontLink')}
          </Link>
        </div>
      </div>

      {/* Right Login Panel */}
      <div className="lg:col-span-7 flex items-center justify-center p-6 sm:p-12">
        <div className="erp-card w-full max-w-md p-6 sm:p-8">
          <h2 className="text-xl font-bold">{t('login.signInTitle')}</h2>
          <p className="text-xs mt-1" style={{ color: 'var(--color-ink-muted)' }}>
            {t('login.signInSub')}
          </p>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label htmlFor="login-email" className="block text-xs font-medium mb-1">
                {t('login.emailLabel')}
              </label>
              <input
                id="login-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-md border px-3 py-2 text-sm"
                style={{ borderColor: 'var(--color-border-strong)', backgroundColor: 'var(--color-surface)' }}
              />
            </div>

            <div>
              <label htmlFor="login-password" className="block text-xs font-medium mb-1">
                {t('login.passwordLabel')}
              </label>
              <input
                id="login-password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-md border px-3 py-2 text-sm"
                style={{ borderColor: 'var(--color-border-strong)', backgroundColor: 'var(--color-surface)' }}
              />
            </div>

            <Button type="submit" loading={submitting} className="w-full" size="lg">
              {t('login.signInBtn')}
            </Button>
          </form>
        </div>
      </div>
    </div>
  );
}
