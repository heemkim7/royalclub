import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useFxLevel } from '../utils/fxSettings';
import { pokerSound } from '../utils/sound';
import {
  THROW_PROP_IDS,
  THROW_PROP_META,
  parabolicPoint,
  streakBadgeLabel,
  type ThrowPropId,
} from '../utils/tableUxLogic';
import type { LiveThrowEvent, MuckFlight } from '../hooks/useTableCosmetics';
import { usePrefersReducedMotion } from '../hooks/useTableCosmetics';

export const OnFireAura: React.FC<{ streak: number; children: React.ReactNode }> = ({
  streak,
  children,
}) => {
  const { fxLevel } = useFxLevel();
  const reduced = usePrefersReducedMotion();
  const badge = streakBadgeLabel(streak);
  const show = Boolean(badge) && fxLevel !== 'off' && !reduced;

  return (
    <div className={`relative ${show ? 'on-fire-seat' : ''}`} data-on-fire={show ? String(streak) : undefined}>
      {show && (
        <div aria-hidden="true" className="pointer-events-none absolute -inset-2 z-0 overflow-visible">
          <span className="on-fire-ember absolute left-[12%] top-[8%]" />
          <span className="on-fire-ember absolute right-[10%] top-[18%]" style={{ animationDelay: '180ms' }} />
          <span className="on-fire-ember absolute left-[40%] -bottom-1" style={{ animationDelay: '320ms' }} />
          {fxLevel === 'high' && (
            <>
              <span className="on-fire-ember absolute left-[22%] top-[42%]" style={{ animationDelay: '90ms' }} />
              <span className="on-fire-ember absolute right-[24%] bottom-[18%]" style={{ animationDelay: '240ms' }} />
            </>
          )}
        </div>
      )}
      {badge && (
        <span className="pointer-events-none absolute -top-3 left-1/2 z-30 -translate-x-1/2 rounded-full border border-orange-300/70 bg-[#3B1408]/92 px-1.5 py-[1px] text-[9px] font-extrabold text-orange-100 shadow">
          {badge}
        </span>
      )}
      <div className="relative z-[1]">{children}</div>
    </div>
  );
};

export const ThrowTargetButton: React.FC<{
  enabled: boolean;
  seatIndex: number;
  shaken?: boolean;
  onThrow: (seatIndex: number, propId: ThrowPropId) => void;
  children: React.ReactNode;
}> = ({ enabled, seatIndex, shaken = false, onThrow, children }) => {
  const [open, setOpen] = useState(false);
  const pickerRef = useRef<HTMLDivElement | null>(null);

  useLayoutEffect(() => {
    if (!open || !pickerRef.current) return;
    const el = pickerRef.current;
    el.style.marginLeft = '0px';
    const rect = el.getBoundingClientRect();
    let dx = 0;
    if (rect.left < 8) dx = 8 - rect.left;
    if (rect.right > window.innerWidth - 8) dx -= rect.right - (window.innerWidth - 8);
    if (dx !== 0) el.style.marginLeft = `${dx}px`;
  }, [open]);

  if (!enabled) {
    return <div className={shaken ? 'animate-seat-hit' : ''}>{children}</div>;
  }

  return (
    <div
      className={`relative ${shaken ? 'animate-seat-hit' : ''}`}
      data-throw-target={seatIndex}
      onClick={(e) => {
        const target = e.target as HTMLElement | null;
        if (target?.closest('button, a, input, [data-squeeze-card="true"]')) return;
        setOpen((v) => !v);
      }}
    >
      {children}
      {open && (
        <div
          ref={pickerRef}
          data-throw-picker="true"
          className="absolute bottom-full left-1/2 z-[60] mb-1 flex -translate-x-1/2 gap-1 rounded-full border border-[#D4AF37]/45 bg-[#120E0A]/95 px-1.5 py-1 shadow-xl"
        >
          {THROW_PROP_IDS.map((id) => (
            <button
              key={id}
              type="button"
              data-throw-prop={id}
              title={THROW_PROP_META[id].labelKo}
              aria-label={`${THROW_PROP_META[id].labelKo} 던지기`}
              onClick={(e) => {
                e.stopPropagation();
                onThrow(seatIndex, id);
                setOpen(false);
              }}
              className="flex h-8 w-8 items-center justify-center rounded-full text-base hover:bg-white/10 active:scale-90"
            >
              {THROW_PROP_META[id].emoji}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

export const ThrowFlightLayer: React.FC<{
  throws: LiveThrowEvent[];
  getAnchor: (seatIndex: number) => { x: number; y: number };
}> = ({ throws, getAnchor }) => {
  const { fxLevel } = useFxLevel();
  if (throws.length === 0) return null;

  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-[36] overflow-hidden">
      {throws.map((ev) => {
        const from = getAnchor(ev.fromSeatIndex);
        const to = getAnchor(ev.targetSeatIndex);
        return (
          <ThrowFlightItem
            key={ev.id}
            propId={ev.propId}
            from={from}
            to={to}
            fancy={fxLevel === 'high'}
          />
        );
      })}
    </div>
  );
};

const ThrowFlightItem: React.FC<{
  propId: ThrowPropId;
  from: { x: number; y: number };
  to: { x: number; y: number };
  fancy: boolean;
}> = ({ propId, from, to, fancy }) => {
  const [t, setT] = useState(0);
  const [burst, setBurst] = useState(false);

  useEffect(() => {
    let raf = 0;
    const start = performance.now();
    const dur = 620;
    const step = (now: number) => {
      const p = Math.min(1, (now - start) / dur);
      setT(p);
      if (p < 1) raf = requestAnimationFrame(step);
      else setBurst(true);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, []);

  const pt = parabolicPoint(from, to, t, 16);
  return (
    <>
      {t < 1 && (
        <span
          className="absolute text-xl drop-shadow-[0_6px_10px_rgba(0,0,0,0.55)]"
          style={{ left: `${pt.x}%`, top: `${pt.y}%`, transform: 'translate(-50%, -50%)' }}
        >
          {THROW_PROP_META[propId].emoji}
        </span>
      )}
      {burst && <ThrowBurst propId={propId} x={to.x} y={to.y} fancy={fancy} />}
    </>
  );
};

const ThrowBurst: React.FC<{ propId: ThrowPropId; x: number; y: number; fancy: boolean }> = ({
  propId,
  x,
  y,
  fancy,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const size = fancy ? 120 : 84;
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    ctx.scale(dpr, dpr);
    const count = fancy ? 18 : 8;
    const particles = Array.from({ length: count }).map((_, i) => ({
      x: size / 2,
      y: size / 2,
      vx: Math.cos((i / count) * Math.PI * 2) * (1.4 + Math.random() * 2.2),
      vy: Math.sin((i / count) * Math.PI * 2) * (1.4 + Math.random() * 2.2) - 0.6,
      life: 1,
      color:
        propId === 'tomato'
          ? '#E11D48'
          : propId === 'cash'
            ? '#86EFAC'
            : propId === 'champagne'
              ? '#FDE68A'
              : propId === 'ice'
                ? '#BAE6FD'
                : '#FDBA74',
    }));
    let raf = 0;
    const tick = () => {
      ctx.clearRect(0, 0, size, size);
      let alive = false;
      for (const p of particles) {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.08;
        p.life -= 0.035;
        if (p.life > 0) {
          alive = true;
          ctx.globalAlpha = Math.max(0, p.life);
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, propId === 'cash' ? 3.2 : 2.4, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
      if (alive) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [fancy, propId]);

  return (
    <canvas
      ref={canvasRef}
      className="pointer-events-none absolute"
      style={{ left: `${x}%`, top: `${y}%`, width: fancy ? 120 : 84, height: fancy ? 120 : 84, transform: 'translate(-50%, -50%)' }}
    />
  );
};

export const RiffleShuffleOverlay: React.FC<{ active: boolean; hwatu?: boolean }> = ({
  active,
  hwatu = false,
}) => {
  const { fxLevel } = useFxLevel();
  const reduced = usePrefersReducedMotion();
  if (!active || fxLevel === 'off' || reduced) return null;
  const tone = hwatu ? 'from-[#9F1239] to-[#450A0A]' : 'from-[#7F1D2C] to-[#26060D]';
  return (
    <div
      aria-hidden="true"
      data-riffle-shuffle="true"
      className="pointer-events-none absolute inset-0 z-[28] flex items-center justify-center"
    >
      <div className="relative h-16 w-28">
        <div className={`riffle-half riffle-left absolute left-1 top-2 h-14 w-12 rounded-md border border-[#F5E0A3]/40 bg-gradient-to-br ${tone}`} />
        <div className={`riffle-half riffle-right absolute right-1 top-2 h-14 w-12 rounded-md border border-[#F5E0A3]/40 bg-gradient-to-br ${tone}`} />
      </div>
    </div>
  );
};

export const FoldMuckLayer: React.FC<{ flights: MuckFlight[] }> = ({ flights }) => {
  const { fxLevel } = useFxLevel();
  if (fxLevel === 'off' || flights.length === 0) return null;
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-[27] overflow-hidden">
      {flights.map((f) => (
        <div
          key={f.id}
          className="animate-fold-muck absolute h-12 w-8 rounded-[5px] border border-[#F5E0A3]/50 shadow-lg"
          style={{
            left: `${f.fromX}%`,
            top: `${f.fromY}%`,
            background:
              f.kind === 'hwatu'
                ? 'linear-gradient(135deg,#9F1239,#450A0A)'
                : 'linear-gradient(135deg,#7F1D2C,#26060D)',
          }}
        />
      ))}
    </div>
  );
};

export const MoneyRainCanvas: React.FC<{ burstKey: number }> = ({ burstKey }) => {
  const { fxLevel } = useFxLevel();
  const reduced = usePrefersReducedMotion();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!burstKey || fxLevel === 'off' || reduced) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const parent = canvas.parentElement;
    const w = parent?.clientWidth || window.innerWidth;
    const h = parent?.clientHeight || window.innerHeight;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const heavy = fxLevel === 'high';
    const coins = Array.from({ length: heavy ? 42 : 16 }).map(() => ({
      x: Math.random() * w,
      y: -20 - Math.random() * 80,
      r: 6 + Math.random() * 7,
      vy: 2.2 + Math.random() * 3.4,
      vx: (Math.random() - 0.5) * 1.6,
      rot: Math.random() * Math.PI,
      vr: (Math.random() - 0.5) * 0.2,
      bill: Math.random() > 0.55,
    }));
    const start = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const elapsed = now - start;
      ctx.clearRect(0, 0, w, h);
      const ring = Math.min(1, elapsed / 700);
      ctx.beginPath();
      ctx.strokeStyle = `rgba(250, 204, 21, ${0.55 * (1 - ring)})`;
      ctx.lineWidth = 3;
      ctx.arc(w / 2, h / 2, 30 + ring * Math.max(w, h) * 0.48, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.strokeStyle = `rgba(244, 63, 94, ${0.35 * (1 - ring)})`;
      ctx.arc(w / 2, h / 2, 18 + ring * Math.max(w, h) * 0.36, 0, Math.PI * 2);
      ctx.stroke();

      for (const c of coins) {
        c.x += c.vx;
        c.y += c.vy;
        c.rot += c.vr;
        ctx.save();
        ctx.translate(c.x, c.y);
        ctx.rotate(c.rot);
        if (c.bill) {
          ctx.fillStyle = '#86EFAC';
          ctx.fillRect(-9, -5, 18, 10);
          ctx.strokeStyle = '#166534';
          ctx.strokeRect(-9, -5, 18, 10);
        } else {
          ctx.beginPath();
          ctx.fillStyle = '#FACC15';
          ctx.ellipse(0, 0, c.r, c.r * 0.72, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#FDE68A';
          ctx.stroke();
        }
        ctx.restore();
      }
      if (elapsed < 2000) raf = requestAnimationFrame(tick);
      else ctx.clearRect(0, 0, w, h);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [burstKey, fxLevel, reduced]);

  if (!burstKey || fxLevel === 'off' || reduced) return null;
  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      data-money-rain="true"
      className="pointer-events-none absolute inset-0 z-[42]"
    />
  );
};

export const DealerTipButton: React.FC<{ visible: boolean }> = ({ visible }) => {
  const [thanks, setThanks] = useState(false);
  const [flying, setFlying] = useState(false);
  if (!visible && !thanks && !flying) return null;

  return (
    <div className="pointer-events-none absolute left-[27%] top-8 z-[30] max-sm:left-[58%] sm:left-[29%]">
      {visible && !flying && (
        <button
          type="button"
          data-dealer-tip="true"
          onClick={() => {
            pokerSound.unlock();
            pokerSound.playDealerTipChime();
            setFlying(true);
            window.setTimeout(() => {
              setFlying(false);
              setThanks(true);
              window.setTimeout(() => setThanks(false), 1400);
            }, 520);
          }}
          className="pointer-events-auto rounded-full border border-[#F5E0A3]/70 bg-[#2A1D06]/92 px-2 py-0.5 text-[10px] font-extrabold text-[#FFF4D2] shadow-lg hover:brightness-110"
        >
          팁 주기
        </button>
      )}
      {flying && (
        <span aria-hidden="true" className="animate-dealer-tip-chip pointer-events-none absolute left-2 top-0 text-lg">
          🪙
        </span>
      )}
      {thanks && (
        <span className="pointer-events-none absolute left-0 top-6 whitespace-nowrap rounded-lg border border-[#F5E0A3]/50 bg-[#1A1206]/95 px-2 py-0.5 text-[10px] font-bold text-[#FFF4D2] shadow">
          Thank you! ✨
        </span>
      )}
    </div>
  );
};
