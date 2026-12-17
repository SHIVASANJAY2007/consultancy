import { useEffect, useState } from 'react';
import { ShieldAlert, Lock, PhoneCall, AlertTriangle, RotateCcw } from 'lucide-react';
import { ADMIN_SUPPORT_CONTACTS, APP_DEFAULTS } from '../config/constants';
import { useLanguage } from '../contexts/LanguageContext';
import { formatDateTimeIN } from '../utils/formatters';
import {
  getLockoutRemainingMs,
  MAX_LOGIN_ATTEMPTS,
  resetLoginLockout,
} from '../utils/authLockout';
import { Button } from './ui/Button';

export function WebsiteLockedScreen({ lockoutState }) {
  const { t, lang } = useLanguage();
  const [remainingMs, setRemainingMs] = useState(() => getLockoutRemainingMs(lockoutState));

  useEffect(() => {
    const id = setInterval(() => {
      const next = getLockoutRemainingMs(lockoutState);
      setRemainingMs(next);
      if (next <= 0 && lockoutState?.locked) {
        resetLoginLockout();
      }
    }, 1000);
    return () => clearInterval(id);
  }, [lockoutState]);

  const mins = Math.floor(remainingMs / 60000);
  const secs = Math.floor((remainingMs % 60000) / 1000);
  const timerLabel = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

  return (
    <div
      className="min-h-screen w-full flex items-center justify-center p-4 sm:p-8"
      style={{ backgroundColor: 'var(--color-charcoal)', color: 'var(--color-charcoal-ink)' }}
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="locked-title"
    >
      <div
        className="w-full max-w-xl rounded-2xl border p-6 sm:p-8 space-y-6"
        style={{
          backgroundColor: 'var(--color-surface)',
          color: 'var(--color-ink)',
          borderColor: 'var(--color-danger)',
          boxShadow: 'var(--shadow-3)',
        }}
      >
        <div className="flex items-center justify-between gap-3 border-b pb-4" style={{ borderColor: 'var(--color-border)' }}>
          <div className="flex items-center gap-3">
            <img
              src="/SMS.png"
              alt={APP_DEFAULTS.shortBrand}
              className="h-11 w-11 rounded-xl object-contain bg-[#FFFAEC] p-0.5 border shrink-0"
              style={{ borderColor: 'var(--color-border)' }}
            />
            <div>
              <div className="font-display font-bold text-base">{APP_DEFAULTS.shortBrand}</div>
              <div className="text-xs" style={{ color: 'var(--color-ink-muted)' }}>
                Security Protection Active
              </div>
            </div>
          </div>
          <div
            className="h-11 w-11 rounded-xl flex items-center justify-center shrink-0"
            style={{ backgroundColor: 'var(--color-danger-soft)', color: 'var(--color-danger)' }}
          >
            <Lock className="h-5 w-5" />
          </div>
        </div>

        <div className="space-y-2 text-center">
          <div
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider"
            style={{ backgroundColor: 'var(--color-danger-soft)', color: 'var(--color-danger)' }}
          >
            <ShieldAlert className="h-3.5 w-3.5" />
            {lang === 'ta' ? 'அணுகல் தடுக்கப்பட்டது' : 'Access Locked'}
          </div>
          <h1 id="locked-title" className="font-display text-2xl font-bold">
            {t('login.lockedTitle')}
          </h1>
          <p className="text-sm leading-relaxed" style={{ color: 'var(--color-ink-muted)' }}>
            {t('login.lockedSubtitle')}
          </p>
        </div>

        <div
          className="rounded-xl border p-4 flex items-start gap-3 text-xs"
          style={{
            backgroundColor: 'var(--color-warning-soft)',
            borderColor: 'var(--color-warning)',
            color: 'var(--color-ink)',
          }}
        >
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" style={{ color: 'var(--color-warning)' }} />
          <div className="space-y-1">
            <div className="font-bold">{t('login.lockedReason')}</div>
            <div className="font-mono-num text-[11px]" style={{ color: 'var(--color-ink-muted)' }}>
              Failed attempts: {lockoutState?.failedAttempts || MAX_LOGIN_ATTEMPTS} / {MAX_LOGIN_ATTEMPTS}
              {lockoutState?.lockedAt ? ` · Locked at ${formatDateTimeIN(lockoutState.lockedAt)}` : ''}
              {remainingMs > 0 ? ` · Auto-unlocks in ${timerLabel}` : ''}
            </div>
          </div>
        </div>

        <div
          className="rounded-xl border p-5 space-y-3"
          style={{
            backgroundColor: 'var(--color-charcoal)',
            borderColor: 'var(--color-charcoal-border)',
            color: 'var(--color-charcoal-ink)',
          }}
        >
          <div className="text-xs font-bold uppercase tracking-wider text-center" style={{ color: '#FFFFFF' }}>
            {t('login.lockedContactTitle')}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {ADMIN_SUPPORT_CONTACTS.map((c) => (
              <a
                key={c.phone}
                href={c.href}
                className="rounded-xl border px-4 py-3 flex items-center justify-center gap-2 font-mono-num text-sm font-bold transition-transform hover:scale-[1.01]"
                style={{
                  backgroundColor: 'var(--color-charcoal-subtle)',
                  borderColor: 'var(--color-charcoal-border)',
                  color: '#FFFFFF',
                }}
              >
                <PhoneCall className="h-4 w-4 shrink-0" />
                <span>{c.phone}</span>
              </a>
            ))}
          </div>
          {APP_DEFAULTS.showDemoHint && (
            <div className="text-center pt-1 space-y-2">
              <div className="text-[11px]" style={{ color: 'var(--color-charcoal-muted)' }}>
                Demo Mode: Unlock credentials immediately or wait for the lockout timer ({timerLabel}).
              </div>
              <Button size="sm" onClick={() => resetLoginLockout()}>
                <RotateCcw className="h-3.5 w-3.5" />
                Reset Demo Lockout
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
