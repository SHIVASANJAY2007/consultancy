const LOCKOUT_STORAGE_KEY = 'smartmart_lockout';
export const MAX_LOGIN_ATTEMPTS = 5;
export const LOCKOUT_DURATION_MS = 5 * 60 * 1000;
export const LOCKOUT_EVENT = 'smartmart:lockout-changed';

const DEFAULT_LOCK_STATE = {
  failedAttempts: 0,
  locked: false,
  lockedAt: null,
};

function readStoredLockState() {
  if (typeof window === 'undefined') return { ...DEFAULT_LOCK_STATE };
  try {
    const raw = localStorage.getItem(LOCKOUT_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_LOCK_STATE };
    const parsed = JSON.parse(raw);
    const state = {
      failedAttempts: Number(parsed?.failedAttempts || 0),
      locked: Boolean(parsed?.locked),
      lockedAt: parsed?.lockedAt || null,
    };
    if (state.locked && state.lockedAt) {
      const elapsed = Date.now() - new Date(state.lockedAt).getTime();
      if (Number.isFinite(elapsed) && elapsed >= LOCKOUT_DURATION_MS) {
        localStorage.removeItem(LOCKOUT_STORAGE_KEY);
        return { ...DEFAULT_LOCK_STATE };
      }
    }
    return state;
  } catch {
    return { ...DEFAULT_LOCK_STATE };
  }
}

function writeStoredLockState(state) {
  if (typeof window !== 'undefined') {
    try {
      if (!state.failedAttempts && !state.locked && !state.lockedAt) {
        localStorage.removeItem(LOCKOUT_STORAGE_KEY);
      } else {
        localStorage.setItem(LOCKOUT_STORAGE_KEY, JSON.stringify(state));
      }
    } catch {
      // ignore storage quota errors
    }
  }
}

function emitLockoutChanged() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(LOCKOUT_EVENT));
  }
}

export function getLockoutState() {
  return readStoredLockState();
}

export function getLockoutRemainingMs(state = getLockoutState()) {
  if (!state.locked || !state.lockedAt) return 0;
  const elapsed = Date.now() - new Date(state.lockedAt).getTime();
  return Math.max(0, LOCKOUT_DURATION_MS - elapsed);
}

export function recordFailedLoginAttempt() {
  const current = readStoredLockState();
  const nextCount = Number(current.failedAttempts || 0) + 1;
  const shouldLock = nextCount >= MAX_LOGIN_ATTEMPTS;
  const nextState = {
    failedAttempts: nextCount,
    locked: shouldLock || current.locked,
    lockedAt: current.lockedAt || (shouldLock ? new Date().toISOString() : null),
  };
  writeStoredLockState(nextState);
  emitLockoutChanged();
  return nextState;
}

export function resetLoginLockout() {
  writeStoredLockState({ ...DEFAULT_LOCK_STATE });
  emitLockoutChanged();
}

export function getRemainingAttempts(state = getLockoutState()) {
  return Math.max(0, MAX_LOGIN_ATTEMPTS - Number(state.failedAttempts || 0));
}
