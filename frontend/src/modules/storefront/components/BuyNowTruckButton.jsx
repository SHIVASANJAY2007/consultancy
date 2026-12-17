import { useEffect, useRef, useState } from 'react';
import { Gift } from 'lucide-react';
import './BuyNowTruckButton.css';

const T = {
  labelOut: [0, 240],
  square: [60, 520],
  cab: [160, 660],
  wheels: [420, 820],
  lamp: [760, 940],
  drive: [1000, 2100],
  slip: 1380,
};

const WHEEL_R = 7;
const LIFT = 10;

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const lerp = (a, b, k) => a + (b - a) * k;
const easeOut = (t) => 1 - Math.pow(1 - t, 3);
const easeLaunch = (t) =>
  t < 0.28 ? 3.2 * t * t * (1 - 0.2 * t) : 1 - Math.pow(1 - t, 2.6);

function WheelSvg({ wheelRef, className }) {
  return (
    <div ref={wheelRef} className={`ck-wheel-wrap ${className}`}>
      <svg viewBox="0 0 24 24" className="ck-wheel-svg" aria-hidden="true">
        <circle cx="12" cy="12" r="10" fill="#171717" stroke="#FFFFFF" strokeWidth="2" />
        <circle cx="12" cy="12" r="4" fill="#FFFFFF" />
        <path d="M12 3 V9 M12 15 V21 M3 12 H9 M15 12 H21" stroke="#FFFFFF" strokeWidth="1.6" strokeLinecap="round" />
      </svg>
    </div>
  );
}

export function BuyNowTruckButton({
  label = 'Buy now',
  price = '',
  doneLabel = 'Ordered',
  eta = '',
  orderNumber = '',
  disabled = false,
  resetAfter = 3200,
  onOrder,
  onAnimationComplete,
  className = '',
}) {
  const [phase, setPhase] = useState('idle');
  const [slipOn, setSlipOn] = useState(false);

  const rootRef = useRef(null);
  const boxRef = useRef(null);
  const labelRef = useRef(null);
  const rigRef = useRef(null);
  const cabRef = useRef(null);
  const lampRef = useRef(null);
  const rearWheelRef = useRef(null);
  const frontWheelRef = useRef(null);
  const rafRef = useRef(null);
  const resetTimerRef = useRef(null);

  const resetVisuals = () => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    if (resetTimerRef.current) clearTimeout(resetTimerRef.current);

    if (boxRef.current) {
      boxRef.current.style.width = '100%';
      boxRef.current.style.borderRadius = '29px';
      boxRef.current.style.opacity = '1';
    }
    if (labelRef.current) {
      labelRef.current.style.opacity = '1';
      labelRef.current.style.transform = 'scale(1)';
    }
    if (rigRef.current) {
      rigRef.current.style.opacity = '0';
      rigRef.current.style.transform = 'translate(-50%, -50%)';
    }
    if (cabRef.current) {
      cabRef.current.style.opacity = '0';
      cabRef.current.style.transform = 'translateX(-14px)';
    }
    if (lampRef.current) {
      lampRef.current.style.opacity = '0';
    }
    [rearWheelRef.current, frontWheelRef.current].forEach((w) => {
      if (w) {
        w.style.opacity = '0';
        w.style.transform = `translateY(-${LIFT}px) rotate(0deg)`;
      }
    });

    setSlipOn(false);
    setPhase('idle');
  };

  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      if (resetTimerRef.current) clearTimeout(resetTimerRef.current);
    };
  }, []);

  const handleClick = async () => {
    if (disabled || phase !== 'idle') return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let orderPromise = null;
    if (onOrder) {
      try {
        orderPromise = Promise.resolve(onOrder());
      } catch {
        return;
      }
    }

    if (prefersReduced) {
      try {
        if (orderPromise) await orderPromise;
        setPhase('slip');
        setSlipOn(true);
        onAnimationComplete?.();
        if (resetAfter > 0) {
          resetTimerRef.current = setTimeout(resetVisuals, resetAfter);
        }
      } catch {
        resetVisuals();
      }
      return;
    }

    setPhase('running');
    setSlipOn(false);

    let failed = false;
    if (orderPromise) {
      orderPromise.catch(() => {
        failed = true;
        resetVisuals();
      });
    }

    const rootWidth = rootRef.current?.getBoundingClientRect().width || 300;
    const travel = Math.max(180, rootWidth * 0.72);
    const startTime = performance.now();
    let slipTriggered = false;

    const step = (now) => {
      if (failed) return;
      const elapsed = now - startTime;

      const seg = (range, curve = easeOut) =>
        curve(clamp01((elapsed - range[0]) / (range[1] - range[0])));

      const labelK = seg(T.labelOut);
      if (labelRef.current) {
        labelRef.current.style.opacity = String(1 - labelK);
        labelRef.current.style.transform = `scale(${lerp(1, 0.9, labelK)})`;
      }

      const sqK = seg(T.square);
      if (boxRef.current) {
        const targetW = 62;
        const w = lerp(rootWidth, targetW, sqK);
        boxRef.current.style.width = `${w}px`;
        boxRef.current.style.borderRadius = `${lerp(29, 10, sqK)}px`;
        boxRef.current.style.opacity = elapsed >= T.cab[0] + 80 ? '0' : '1';
      }

      const cabK = seg(T.cab);
      const wheelK = seg(T.wheels);
      const lampK = seg(T.lamp);
      const runX = seg(T.drive, easeLaunch) * travel;
      const spin = ((runX / WHEEL_R) * 180) / Math.PI;

      if (rigRef.current) {
        rigRef.current.style.opacity = elapsed >= T.cab[0] ? String(clamp01(1 - seg([1850, 2100]))) : '0';
        rigRef.current.style.transform = `translate3d(calc(-50% + ${runX}px), calc(-50% - ${
          LIFT * 0.1 * (1 - wheelK)
        }px), 0)`;
      }

      if (cabRef.current) {
        cabRef.current.style.opacity = String(cabK);
        cabRef.current.style.transform = `translateX(${lerp(-14, 0, cabK)}px)`;
      }

      [rearWheelRef.current, frontWheelRef.current].forEach((w) => {
        if (!w) return;
        w.style.opacity = String(wheelK);
        w.style.transform = `translateY(${lerp(-LIFT, 0, wheelK)}px) rotate(${spin}deg)`;
      });

      if (lampRef.current) {
        lampRef.current.style.opacity = String(lampK);
      }

      if (!slipTriggered && elapsed >= T.slip) {
        slipTriggered = true;
        setPhase('slip');
        setSlipOn(true);
      }

      if (elapsed < T.drive[1]) {
        rafRef.current = requestAnimationFrame(step);
      } else if (orderPromise) {
        orderPromise
          .then(() => {
            onAnimationComplete?.();
            if (resetAfter > 0) {
              resetTimerRef.current = setTimeout(resetVisuals, resetAfter);
            }
          })
          .catch(() => resetVisuals());
      } else {
        onAnimationComplete?.();
        if (resetAfter > 0) {
          resetTimerRef.current = setTimeout(resetVisuals, resetAfter);
        }
      }
    };

    rafRef.current = requestAnimationFrame(step);
  };

  return (
    <div ref={rootRef} className={`ck-root ${className}`}>
      <button
        type="button"
        onClick={handleClick}
        disabled={disabled || phase !== 'idle'}
        className="ck-btn"
        aria-label={price ? `${label} ${price}` : label}
      >
        <div ref={boxRef} className="ck-box">
          <span ref={labelRef} className="ck-label">
            <Gift className="h-4 w-4 ck-label-icon" />
            <span>{label}</span>
            {price && (
              <>
                <span className="ck-divider" aria-hidden="true" />
                <span className="ck-price">{price}</span>
              </>
            )}
          </span>
        </div>

        <div ref={rigRef} className={`ck-rig ${phase !== 'idle' ? 'ck-active' : ''}`} aria-hidden="true">
          <div className="ck-cargo">
            <div className="ck-cargo-stripe" />
          </div>
          <div ref={cabRef} className="ck-cab">
            <div className="ck-window" />
            <div className="ck-bumper" />
            <div ref={lampRef} className="ck-lamp" />
          </div>
          <WheelSvg wheelRef={rearWheelRef} className="ck-rear" />
          <WheelSvg wheelRef={frontWheelRef} className="ck-front" />
        </div>

        <div className={`ck-slip ${slipOn ? 'ck-on' : ''}`} aria-live="polite">
          <svg viewBox="0 0 24 24" className="ck-tick" aria-hidden="true">
            <circle cx="12" cy="12" r="11" />
            <path d="M7 12.5 L10.3 15.8 L17.2 8.8" />
          </svg>
          <div className="ck-slip-text">
            <span className="ck-slip-title">
              {doneLabel}
              {orderNumber ? ` · #${orderNumber}` : ''}
            </span>
            {eta && <span className="ck-slip-eta">{eta}</span>}
          </div>
        </div>
      </button>
    </div>
  );
}
