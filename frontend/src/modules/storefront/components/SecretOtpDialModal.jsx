import { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, Delete, Lock, ShieldCheck, X, Eye, EyeOff } from 'lucide-react';
import { useAuth } from '../../../contexts/AuthContext';
import { useToast } from '../../../contexts/ToastContext';
import { getErrorMessage } from '../../../services/api';
import { APP_DEFAULTS, DEMO_STAFF_ACCOUNTS, getStaffHomeRoute } from '../../../config/constants';
import {
  getRemainingAttempts,
  recordFailedLoginAttempt,
  resetLoginLockout,
} from '../../../utils/authLockout';

const SECRET_OTP = '2026';
const DIAL_DIGITS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];

export function SecretOtpDialModal({ open, onClose }) {
  const navigate = useNavigate();
  const { login } = useAuth();
  const toast = useToast();

  const [code, setCode] = useState('');
  const [dialAngle, setDialAngle] = useState(0);
  const [phase, setPhase] = useState('dial'); // dial | granted | error | staffLogin
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const resetAll = useCallback(() => {
    setCode('');
    setDialAngle(0);
    setPhase('dial');
    setEmail('');
    setPassword('');
    setShowPass(false);
    setSubmitting(false);
  }, []);

  useEffect(() => {
    if (!open) resetAll();
  }, [open, resetAll]);

  const handleDigit = useCallback(
    (digit) => {
      if (phase !== 'dial') return;
      const d = Number(digit);
      setDialAngle(d * 36);

      setCode((prev) => {
        if (prev.length >= 4) return prev;
        const next = `${prev}${d}`;
        if (next.length === 4) {
          if (next === SECRET_OTP) {
            setPhase('granted');
            setTimeout(() => {
              setPhase('staffLogin');
            }, 950);
          } else {
            setPhase('error');
            const lockNext = recordFailedLoginAttempt();
            const left = getRemainingAttempts(lockNext);
            if (lockNext.locked) {
              toast.error('Too many invalid OTP attempts. Website locked.');
            } else {
              toast.warning(`Invalid Store OTP (${left} attempt(s) remaining)`);
            }
            setTimeout(() => {
              setCode('');
              setDialAngle(0);
              setPhase('dial');
            }, 650);
          }
        }
        return next;
      });
    },
    [phase, toast]
  );

  // Keyboard support (0-9, Backspace, Escape) while dial is open
  useEffect(() => {
    if (!open || phase !== 'dial') return;
    const onKeyDown = (e) => {
      if (/^\d$/.test(e.key)) {
        e.preventDefault();
        handleDigit(e.key);
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        setCode((prev) => prev.slice(0, -1));
      } else if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, phase, handleDigit, onClose]);

  const handleStaffSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const profile = await login(email.trim(), password);
      resetLoginLockout();
      toast.success(`Access granted: ${profile.fullName} (${profile.roleDisplayName})`);
      onClose();
      navigate(getStaffHomeRoute(profile));
    } catch (err) {
      const lockNext = recordFailedLoginAttempt();
      const left = getRemainingAttempts(lockNext);
      toast.warning(`${getErrorMessage(err, 'Invalid credentials')} (${left} attempt(s) left)`);
    } finally {
      setSubmitting(false);
    }
  };

  if (!open) return null;

  const ringColor =
    phase === 'granted'
      ? '#2EE59D'
      : phase === 'error'
      ? '#F87171'
      : '#2EE59D';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
      <div
        className="glassy-chamfer-card relative w-full max-w-md p-6 text-white overflow-hidden"
        style={{
          borderColor: phase === 'granted' ? '#2EE59D' : 'rgba(148, 197, 255, 0.28)',
        }}
      >
        {/* Close */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Close secret lock"
          className="absolute right-4 top-4 p-1.5 rounded-lg text-white/60 hover:text-white hover:bg-white/10 cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>

        {phase !== 'staffLogin' ? (
          <div className="flex flex-col items-center text-center space-y-5 py-2">
            <div>
              <div className="text-[11px] font-mono-num uppercase tracking-[0.22em] text-[#2EE59D]">
                Owner &amp; Managers Gate
              </div>
              <h3 className="text-lg font-bold mt-1">Secret OTP Dial Lock</h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Tap digits on the dial or type 4-digit store OTP on keyboard
              </p>
            </div>

            {/* Animated Rotary OTP Dial */}
            <div className="relative h-60 w-60 flex items-center justify-center select-none">
              {/* Outer Glowing Ring */}
              <div
                className="absolute inset-0 rounded-full transition-all duration-500"
                style={{
                  border: `3px solid ${ringColor}`,
                  boxShadow:
                    phase === 'granted'
                      ? '0 0 34px rgba(46, 229, 157, 0.75), inset 0 0 24px rgba(46, 229, 157, 0.25)'
                      : phase === 'error'
                      ? '0 0 28px rgba(248, 113, 113, 0.7)'
                      : '0 0 18px rgba(46, 229, 157, 0.35)',
                }}
              />

              {/* Rotating Dial Indicator */}
              <div
                className="absolute inset-3 rounded-full pointer-events-none transition-transform duration-300 ease-out"
                style={{ transform: `rotate(${dialAngle}deg)` }}
              >
                <div
                  className="mx-auto h-2.5 w-2.5 rounded-full -mt-1"
                  style={{
                    backgroundColor: ringColor,
                    boxShadow: `0 0 10px ${ringColor}`,
                  }}
                />
              </div>

              {/* 0-9 Digits Arranged Circularly */}
              {phase === 'dial' &&
                DIAL_DIGITS.map((d) => {
                  const angleRad = ((d * 36 - 90) * Math.PI) / 180;
                  const radius = 92;
                  const x = Math.cos(angleRad) * radius;
                  const y = Math.sin(angleRad) * radius;
                  return (
                    <button
                      key={d}
                      type="button"
                      onClick={() => handleDigit(d)}
                      className="absolute h-8 w-8 rounded-full font-mono-num text-sm font-bold flex items-center justify-center border border-emerald-400/30 bg-[#0D161A] text-emerald-200 hover:bg-[#2EE59D] hover:text-[#070B0E] hover:scale-110 transition-all cursor-pointer"
                      style={{
                        transform: `translate(${x}px, ${y}px)`,
                      }}
                    >
                      {d}
                    </button>
                  );
                })}

              {/* Center Status Circle */}
              <div
                className="relative h-28 w-28 rounded-full flex flex-col items-center justify-center border transition-all duration-300"
                style={{
                  backgroundColor: phase === 'granted' ? 'rgba(46, 229, 157, 0.14)' : '#0B1317',
                  borderColor: phase === 'granted' ? '#2EE59D' : 'rgba(46, 229, 157, 0.25)',
                }}
              >
                {phase === 'granted' ? (
                  <>
                    <Check className="h-10 w-10 text-[#2EE59D] stroke-[3] animate-bounce" />
                    <span className="mt-1 text-[10px] font-mono-num font-bold tracking-[0.2em] text-[#2EE59D]">
                      ACCESS GRANTED
                    </span>
                  </>
                ) : (
                  <>
                    <Lock className="h-5 w-5 mb-1.5" style={{ color: phase === 'error' ? '#F87171' : '#2EE59D' }} />
                    <div className="flex gap-1.5">
                      {[0, 1, 2, 3].map((idx) => (
                        <span
                          key={idx}
                          className="h-2.5 w-2.5 rounded-full border transition-all"
                          style={{
                            borderColor: phase === 'error' ? '#F87171' : '#2EE59D',
                            backgroundColor:
                              idx < code.length
                                ? phase === 'error'
                                  ? '#F87171'
                                  : '#2EE59D'
                                : 'transparent',
                          }}
                        />
                      ))}
                    </div>
                  </>
                )}
              </div>
            </div>

            {/* Footer Controls + Demo OTP Hint */}
            <div className="w-full flex items-center justify-between text-xs pt-1 border-t border-white/10">
              <div className="font-mono-num text-[11px] text-slate-400">
                {APP_DEFAULTS.showDemoHint ? (
                  <span>
                    Store OTP: <strong className="text-[#2EE59D]">{SECRET_OTP}</strong>
                  </span>
                ) : (
                  <span>4-digit authorization code</span>
                )}
              </div>
              <button
                type="button"
                disabled={!code.length || phase !== 'dial'}
                onClick={() => setCode((prev) => prev.slice(0, -1))}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-white/15 text-slate-300 hover:bg-white/10 disabled:opacity-40 cursor-pointer"
              >
                <Delete className="h-3.5 w-3.5" /> Backspace
              </button>
            </div>
          </div>
        ) : (
          /* Step B: Owner & Managers Role-Based Login */
          <div className="space-y-4">
            <div className="flex items-center gap-2.5">
              <div className="h-9 w-9 rounded-lg flex items-center justify-center bg-[#2EE59D]/15 text-[#2EE59D]">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-bold">Owner &amp; Managers Sign In</h3>
                <p className="text-[11px] text-slate-400">
                  OTP Verified · Sign in to open your role-based module
                </p>
              </div>
            </div>

            {APP_DEFAULTS.showDemoHint && (
              <div className="grid grid-cols-2 gap-1.5">
                {DEMO_STAFF_ACCOUNTS.map((acc) => (
                  <button
                    key={acc.email}
                    type="button"
                    onClick={() => {
                      setEmail(acc.email);
                      setPassword(APP_DEFAULTS.demoStaffPassword);
                    }}
                    className="text-left rounded-lg border border-white/15 bg-white/5 hover:bg-white/10 px-2.5 py-1.5 text-[11px] cursor-pointer"
                  >
                    <div className="font-semibold text-white truncate">{acc.label}</div>
                    <div className="font-mono-num text-[10px] text-slate-400 truncate">{acc.email}</div>
                  </button>
                ))}
              </div>
            )}

            <form onSubmit={handleStaffSubmit} className="space-y-3" autoComplete="off">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Owner / Manager ID or Email *
                </label>
                <input
                  type="text"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="owner@srimurugan.in"
                  className="w-full rounded-lg border border-white/20 bg-[#0D141B] text-white px-3 py-2 text-sm font-mono-num"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Password *</label>
                <div className="relative">
                  <input
                    type={showPass ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full rounded-lg border border-white/20 bg-[#0D141B] text-white pl-3 pr-10 py-2 text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
                  >
                    {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-lg py-2.5 text-sm font-bold bg-[#2EE59D] text-[#070B0E] hover:brightness-110 transition-all cursor-pointer disabled:opacity-60"
              >
                {submitting ? 'Verifying...' : 'Unlock & Open Role Dashboard'}
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
