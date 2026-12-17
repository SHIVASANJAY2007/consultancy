import { useState } from 'react';
import { Eye, EyeOff, AlertTriangle, ShieldCheck, User, Briefcase, PhoneCall, Sparkles } from 'lucide-react';
import { useLanguage } from '../../../contexts/LanguageContext';
import { ADMIN_SUPPORT_CONTACTS, APP_DEFAULTS, DEMO_STAFF_ACCOUNTS } from '../../../config/constants';
import { getLockoutState, getRemainingAttempts, MAX_LOGIN_ATTEMPTS } from '../../../utils/authLockout';
import { Modal } from '../../../components/ui/Modal';
import { Button } from '../../../components/ui/Button';

export function CustomerAuthModal({
  open,
  onClose,
  accountType = 'customer', // customer | staff
  onAccountTypeChange,
  authMode = 'login',
  onAuthModeChange,
  authForm,
  onAuthFormChange,
  onSubmit,
  submitting,
  staffForm,
  onStaffFormChange,
  onStaffSubmit,
  staffSubmitting,
  warningMessage,
}) {
  const { t, lang } = useLanguage();
  const [showPass, setShowPass] = useState(false);

  const lockState = getLockoutState();
  const remaining = getRemainingAttempts(lockState);
  const isStaffTab = accountType === 'staff';
  const showDemo = APP_DEFAULTS.showDemoHint;

  const fillDemoCustomer = () => {
    onAccountTypeChange?.('customer');
    onAuthModeChange?.('login');
    onAuthFormChange((f) => ({
      ...f,
      phone: APP_DEFAULTS.demoCustomerPhone,
      password: APP_DEFAULTS.demoCustomerPassword,
    }));
  };

  const fillDemoStaff = (email) => {
    onAccountTypeChange?.('staff');
    onStaffFormChange({
      email,
      password: APP_DEFAULTS.demoStaffPassword,
    });
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={
        isStaffTab
          ? lang === 'ta'
            ? 'ஊழியர் / உரிமையாளர் உள்நுழைவு'
            : 'Employee & Owner Sign In'
          : authMode === 'register' && showDemo
          ? lang === 'ta'
            ? 'புதிய வாடிக்கையாளர் பதிவு'
            : 'Create Customer Account'
          : lang === 'ta'
          ? 'அங்கீகரிக்கப்பட்ட வாடிக்கையாளர் உள்நுழைவு'
          : 'Verified Customer Sign In'
      }
      subtitle={
        isStaffTab
          ? lang === 'ta'
            ? 'உங்கள் அங்கீகரிக்கப்பட்ட ஊழியர் / உரிமையாளர் ID மூலம் உள்நுழையவும்'
            : 'Access is granted strictly based on verified staff or owner credentials'
          : lang === 'ta'
          ? 'பொருள் விவரங்கள் மற்றும் ஆர்டர்களுக்கு உங்கள் பதிவு செய்யப்பட்ட ID மூலம் உள்நுழையவும்'
          : 'Sign in with your verified Customer ID, phone, or email'
      }
      size="sm"
    >
      <div className="glassy-chamfer-card p-4 space-y-4 text-sm">
        {/* Product Click Auth Gate Warning OR Failed Login Warning */}
        {(warningMessage || lockState.failedAttempts > 0) && (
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
            <div className="space-y-1 leading-relaxed">
              {warningMessage && (
                <>
                  <div className="font-bold" style={{ color: 'var(--color-warning)' }}>
                    {t('shop.loginRequiredTitle')}
                  </div>
                  <div>{warningMessage}</div>
                </>
              )}
              {lockState.failedAttempts > 0 && !lockState.locked && (
                <div className="font-semibold" style={{ color: 'var(--color-danger)' }}>
                  [{lockState.failedAttempts}/{MAX_LOGIN_ATTEMPTS}]{' '}
                  {t('login.attemptsRemainingWarning', { count: remaining })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Top Account Role Switcher: Customer vs Employee / Owner */}
        <div
          className="grid grid-cols-2 gap-1 p-1 rounded-xl border"
          style={{ backgroundColor: 'var(--color-surface-subtle)', borderColor: 'var(--color-border)' }}
        >
          <button
            type="button"
            onClick={() => onAccountTypeChange?.('customer')}
            className="py-1.5 px-2 rounded-lg text-xs font-semibold cursor-pointer transition-colors inline-flex items-center justify-center gap-1.5"
            style={{
              backgroundColor: !isStaffTab ? 'var(--color-active-bg)' : 'transparent',
              color: !isStaffTab ? 'var(--color-active-fg)' : 'var(--color-ink-muted)',
            }}
          >
            <User className="h-3.5 w-3.5" />
            {t('shop.customerTab')}
          </button>
          <button
            type="button"
            onClick={() => onAccountTypeChange?.('staff')}
            className="py-1.5 px-2 rounded-lg text-xs font-semibold cursor-pointer transition-colors inline-flex items-center justify-center gap-1.5"
            style={{
              backgroundColor: isStaffTab ? 'var(--color-active-bg)' : 'transparent',
              color: isStaffTab ? 'var(--color-active-fg)' : 'var(--color-ink-muted)',
            }}
          >
            <Briefcase className="h-3.5 w-3.5" />
            {t('shop.staffOwnerTab')}
          </button>
        </div>

        {isStaffTab ? (
          /* Employee / Owner Credential Login */
          <div className="space-y-3">
            <div
              className="rounded-lg border px-3 py-2 text-[11px] flex items-start gap-2"
              style={{ backgroundColor: 'var(--color-surface-subtle)', borderColor: 'var(--color-border)', color: 'var(--color-ink-muted)' }}
            >
              <ShieldCheck className="h-4 w-4 shrink-0 mt-0.5" style={{ color: 'var(--color-ink)' }} />
              <span>{t('shop.staffOwnerHint')}</span>
            </div>

            {showDemo && (
              <div className="space-y-1.5">
                <div className="text-[11px] font-semibold" style={{ color: 'var(--color-ink-muted)' }}>
                  {lang === 'ta' ? 'மாதிரி உரிமையாளர் / ஊழியர் கணக்குகள்:' : 'Demo Role Credentials:'}
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {DEMO_STAFF_ACCOUNTS.map((acc) => (
                    <button
                      key={acc.email}
                      type="button"
                      onClick={() => fillDemoStaff(acc.email)}
                      className="text-left rounded-lg border px-2.5 py-1.5 text-[11px] cursor-pointer hover:bg-[var(--color-surface-hover)] transition-colors"
                      style={{
                        borderColor: staffForm.email === acc.email ? 'var(--color-ink)' : 'var(--color-border)',
                        backgroundColor: 'var(--color-surface-subtle)',
                      }}
                    >
                      <div className="font-semibold truncate">{acc.label}</div>
                      <div className="font-mono-num text-[10px] truncate" style={{ color: 'var(--color-ink-muted)' }}>
                        {acc.email}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <form onSubmit={onStaffSubmit} className="space-y-3" autoComplete="off">
              <div>
                <label className="block text-xs font-medium mb-1">{t('login.emailLabel')} *</label>
                <input
                  type="text"
                  required
                  autoComplete="username"
                  value={staffForm.email}
                  onChange={(e) => onStaffFormChange((f) => ({ ...f, email: e.target.value }))}
                  placeholder="EMP-001 or staff@srimurugan.in"
                  className="w-full rounded-lg border px-3 py-2 text-sm font-mono-num"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">{t('login.passwordLabel')} *</label>
                <div className="relative">
                  <input
                    type={showPass ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    value={staffForm.password}
                    onChange={(e) => onStaffFormChange((f) => ({ ...f, password: e.target.value }))}
                    className="w-full rounded-lg border pl-3 pr-10 py-2 text-sm"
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
              <Button type="submit" variant="dark" className="w-full" loading={staffSubmitting}>
                {t('login.signInBtn')}
              </Button>
            </form>
          </div>
        ) : (
          /* Customer Login (Demo helper & Register visible when VITE_SHOW_DEMO !== 'false') */
          <div className="space-y-3">
            {showDemo && (
              <>
                <div
                  className="grid grid-cols-2 gap-1 p-1 rounded-xl border"
                  style={{ backgroundColor: 'var(--color-surface-subtle)', borderColor: 'var(--color-border)' }}
                >
                  {[
                    { id: 'login', label: t('shop.signIn') },
                    { id: 'register', label: lang === 'ta' ? 'புதிய பதிவு' : 'Register' },
                  ].map((tab) => {
                    const active = authMode === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => onAuthModeChange?.(tab.id)}
                        className="py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors"
                        style={{
                          backgroundColor: active ? 'var(--color-surface)' : 'transparent',
                          color: active ? 'var(--color-ink)' : 'var(--color-ink-muted)',
                          boxShadow: active ? 'var(--shadow-1)' : 'none',
                        }}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>

                <div
                  className="rounded-xl border p-3 flex items-center justify-between gap-2 text-xs"
                  style={{ backgroundColor: 'var(--color-accent-soft)', borderColor: 'var(--color-border-strong)' }}
                >
                  <div>
                    <div className="font-semibold flex items-center gap-1">
                      <Sparkles className="h-3.5 w-3.5" style={{ color: 'var(--color-accent-text)' }} />
                      {lang === 'ta' ? 'மாதிரி வாடிக்கையாளர்' : 'Demo Customer'}
                    </div>
                    <div className="font-mono-num text-[11px] mt-0.5" style={{ color: 'var(--color-ink-muted)' }}>
                      {APP_DEFAULTS.demoCustomerPhone} · {APP_DEFAULTS.demoCustomerPassword}
                    </div>
                  </div>
                  <Button size="sm" variant="dark" onClick={fillDemoCustomer}>
                    {lang === 'ta' ? 'நிரப்பு' : 'Auto Fill'}
                  </Button>
                </div>
              </>
            )}

            <form onSubmit={onSubmit} className="space-y-3" autoComplete="off">
              {showDemo && authMode === 'register' && (
                <>
                  <div>
                    <label className="block text-xs font-medium mb-1">
                      {lang === 'ta' ? 'முழு பெயர் *' : 'Full Name *'}
                    </label>
                    <input
                      required
                      minLength={2}
                      value={authForm.fullName}
                      onChange={(e) => onAuthFormChange((f) => ({ ...f, fullName: e.target.value }))}
                      placeholder="Karthik Subramanian"
                      className="w-full rounded-lg border px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">
                      {lang === 'ta' ? 'மின்னஞ்சல் (விருப்பம்)' : 'Email (optional)'}
                    </label>
                    <input
                      type="email"
                      value={authForm.email}
                      onChange={(e) => onAuthFormChange((f) => ({ ...f, email: e.target.value }))}
                      placeholder="name@example.com"
                      className="w-full rounded-lg border px-3 py-2 text-sm"
                    />
                  </div>
                </>
              )}

              <div>
                <label className="block text-xs font-medium mb-1">
                  {lang === 'ta'
                    ? 'வாடிக்கையாளர் ID / தொலைபேசி / மின்னஞ்சல் *'
                    : 'Customer ID / Registered Phone / Email *'}
                </label>
                <input
                  required
                  minLength={3}
                  autoComplete="username"
                  value={authForm.phone}
                  onChange={(e) => onAuthFormChange((f) => ({ ...f, phone: e.target.value }))}
                  placeholder="CUST-1001 or registered phone/email"
                  className="w-full rounded-lg border px-3 py-2 text-sm font-mono-num"
                />
              </div>

              <div>
                <label className="block text-xs font-medium mb-1">
                  {lang === 'ta' ? 'கடவுச்சொல் *' : 'Password *'}
                </label>
                <div className="relative">
                  <input
                    type={showPass ? 'text' : 'password'}
                    required
                    minLength={1}
                    autoComplete="current-password"
                    value={authForm.password}
                    onChange={(e) => onAuthFormChange((f) => ({ ...f, password: e.target.value }))}
                    className="w-full rounded-lg border pl-3 pr-10 py-2 text-sm"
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

              <Button type="submit" variant="dark" className="w-full" loading={submitting}>
                {showDemo && authMode === 'register'
                  ? lang === 'ta'
                    ? 'கணக்கு உருவாக்கு'
                    : 'Create Account'
                  : t('shop.signIn')}
              </Button>
            </form>
          </div>
        )}

        {/* Administrator Contact Notice */}
        <div
          className="rounded-xl border p-3 text-[11px] space-y-1.5"
          style={{
            backgroundColor: 'var(--color-surface-subtle)',
            borderColor: 'var(--color-border)',
            color: 'var(--color-ink-muted)',
          }}
        >
          <div className="font-bold" style={{ color: 'var(--color-ink)' }}>
            {t('shop.needIdTitle')}
          </div>
          <p>{t('shop.needIdBody')}</p>
          <div className="flex flex-wrap gap-3 pt-0.5 font-mono-num font-bold" style={{ color: 'var(--color-ink)' }}>
            {ADMIN_SUPPORT_CONTACTS.map((c) => (
              <a key={c.phone} href={c.href} className="inline-flex items-center gap-1 hover:underline">
                <PhoneCall className="h-3 w-3" /> {c.phone}
              </a>
            ))}
          </div>
        </div>
      </div>
    </Modal>
  );
}
