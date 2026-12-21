import React, { useEffect, useState } from 'react';
import { Coffee } from 'lucide-react';
import { useFxLevel } from '../utils/fxSettings';
import { pokerSound } from '../utils/sound';

/**
 * Dark radial outer vignette + center showdown spotlight overlay (pointer-events-none).
 * Only renders when fxLevel === 'high' and active is true.
 */
export const ShowdownSpotlightOverlay: React.FC<{ active: boolean; className?: string }> = ({
  active,
  className = '',
}) => {
  const { fxLevel } = useFxLevel();
  if (!active || fxLevel !== 'high') return null;

  return (
    <div
      aria-hidden="true"
      data-spotlight-active="true"
      className={`animate-spotlight-in pointer-events-none fixed inset-0 z-[18] ${className}`}
      style={{
        backdropFilter: 'saturate(0.38) brightness(0.68)',
        WebkitBackdropFilter: 'saturate(0.38) brightness(0.68)',
        maskImage:
          'radial-gradient(ellipse 52% 46% at 50% 48%, transparent 0%, transparent 26%, black 66%)',
        WebkitMaskImage:
          'radial-gradient(ellipse 52% 46% at 50% 48%, transparent 0%, transparent 26%, black 66%)',
        background:
          'radial-gradient(ellipse 56% 48% at 50% 48%, rgba(0,0,0,0.08) 0%, rgba(0,0,0,0.48) 54%, rgba(0,0,0,0.86) 100%)',
      }}
    />
  );
};

/**
 * Brief 240ms screen flash for climax drops, all-in slams, or monster reveals.
 */
export const ImpactFlashOverlay: React.FC<{
  flashKey: number | string;
  tone?: 'gold' | 'crimson' | 'white';
}> = ({ flashKey, tone = 'gold' }) => {
  const { fxLevel } = useFxLevel();
  if (!flashKey || fxLevel !== 'high') return null;
  const bg =
    tone === 'crimson'
      ? 'radial-gradient(circle at center, rgba(254,215,170,0.6), rgba(220,38,38,0.32) 60%, transparent 100%)'
      : tone === 'white'
        ? 'rgba(255,250,235,0.55)'
        : 'radial-gradient(circle at center, rgba(255,248,200,0.68), rgba(212,175,55,0.28) 65%, transparent 100%)';
  return (
    <div
      key={flashKey}
      aria-hidden="true"
      data-impact-flash="true"
      className="animate-impact-flash pointer-events-none fixed inset-0 z-[36]"
      style={{ background: bg }}
    />
  );
};

/**
 * Balatro-inspired rolling pot counter that counts upward swiftly and pops in gold.
 */
export const AnimatedChipCount: React.FC<{
  value: number;
  className?: string;
}> = ({ value, className = '' }) => {
  const { fxLevel } = useFxLevel();
  const [displayValue, setDisplayValue] = useState(value);
  const [popKey, setPopKey] = useState(0);
  const prevRef = React.useRef(value);

  useEffect(() => {
    const from = prevRef.current;
    prevRef.current = value;
    if (fxLevel === 'off' || value === from) {
      setDisplayValue(value);
      return;
    }
    if (value > from) {
      setPopKey((k) => k + 1);
    }
    const start = performance.now();
    const duration = value > from ? 360 : 200;
    let raf = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplayValue(Math.round(from + (value - from) * eased));
      if (t < 1) {
        raf = window.requestAnimationFrame(tick);
      }
    };
    raf = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(raf);
  }, [value, fxLevel]);

  return (
    <span
      key={popKey}
      data-pot-count={value}
      className={`inline-block tabular-nums ${popKey > 0 && fxLevel !== 'off' ? 'animate-pot-count-pop' : ''} ${className}`}
    >
      {displayValue.toLocaleString()}
    </span>
  );
};

/**
 * Live ambient Fever/Heat rim glow around the mahogany/felt table rail.
 * Gradually heats up during escalating raises/late streets so normal turns stay exciting.
 */
export const TableHeatRailGlow: React.FC<{
  heatLevel: 0 | 1 | 2 | 3;
  className?: string;
}> = ({ heatLevel, className = '' }) => {
  const { fxLevel } = useFxLevel();
  if (fxLevel === 'off' || heatLevel === 0) return null;

  const styleMap: Record<1 | 2 | 3, string> = {
    1: '0 0 28px rgba(245, 198, 66, 0.28), inset 0 0 24px rgba(245, 198, 66, 0.14)',
    2: '0 0 42px rgba(249, 115, 22, 0.42), inset 0 0 34px rgba(249, 115, 22, 0.2)',
    3: '0 0 58px rgba(239, 68, 68, 0.56), inset 0 0 44px rgba(251, 191, 36, 0.24)',
  };

  return (
    <div
      aria-hidden="true"
      data-table-heat={heatLevel}
      className={`pointer-events-none absolute inset-0 rounded-[inherit] ${
        heatLevel >= 2 && fxLevel === 'high' ? 'animate-heat-rail' : ''
      } ${className}`}
      style={{ boxShadow: styleMap[heatLevel as 1 | 2 | 3] }}
    />
  );
};

/**
 * Traditional vermilion calligraphy seal stamp ("광땡", "어사", "잡이", "재경기")
 * slammed dramatically into the Seotda table corner.
 */
export const HwatuInkStamp: React.FC<{
  label: string | null;
  stampKey: number;
}> = ({ label, stampKey }) => {
  const { fxLevel } = useFxLevel();
  if (!label || !stampKey || fxLevel === 'off') return null;

  return (
    <div
      key={stampKey}
      aria-hidden="true"
      data-hwatu-stamp={label}
      className="animate-ink-stamp-slam pointer-events-none fixed left-[74%] top-[28%] sm:left-[68%] sm:top-[26%] z-[42] flex h-20 w-20 sm:h-24 sm:w-24 items-center justify-center rounded-xl border-[5px] border-[#DC2626] bg-[#991B1B]/22 text-center shadow-[0_0_24px_rgba(220,38,38,0.55),inset_0_0_12px_rgba(220,38,38,0.45)]"
    >
      <span className="font-serif text-xl sm:text-2xl font-black leading-tight tracking-widest text-[#FEE2E2] drop-shadow-[0_2px_4px_rgba(127,29,29,0.95)]">
        {label}
      </span>
    </div>
  );
};

export interface TableRippleItem {
  id: number;
  xPct: number;
  yPct: number;
}

/**
 * Non-blocking concentric felt ripple ring spawned at the touch/tap coordinate.
 */
export const TableRippleLayer: React.FC<{ ripples: TableRippleItem[] }> = ({ ripples }) => {
  if (ripples.length === 0) return null;
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-[28] overflow-hidden rounded-[inherit]">
      {ripples.map((r) => (
        <span
          key={r.id}
          className="animate-table-ripple absolute -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[#F5E0A3]/80 shadow-[0_0_16px_rgba(245,224,163,0.4)]"
          style={{ left: `${r.xPct}%`, top: `${r.yPct}%`, width: 22, height: 22 }}
        />
      ))}
    </div>
  );
};

/**
 * Brief non-blocking floating toast for table hand-signal gestures ("톡톡 · 체크!", "스윽 · 스탠드!").
 */
export const GestureToast: React.FC<{ message: string | null; toastKey: number }> = ({
  message,
  toastKey,
}) => {
  if (!message) return null;
  return (
    <div
      key={toastKey}
      aria-live="polite"
      data-gesture-toast="true"
      className="animate-gesture-toast pointer-events-none absolute left-1/2 top-3 z-[38] -translate-x-1/2 rounded-full border border-[#F5E0A3]/65 bg-[#0A1912]/94 px-3.5 py-1 text-xs font-extrabold text-[#FFF4D2] shadow-[0_6px_22px_rgba(0,0,0,0.65)] whitespace-nowrap"
    >
      {message}
    </div>
  );
};

const GESTURE_TIP_STORAGE_KEY = 'royalclub_gesture_tip_seen';

/**
 * One-time subtle first-visit tip badge explaining felt double-tap / swipe gestures.
 * Persists dismissal in localStorage.
 */
export const GestureTipBadge: React.FC<{ text: string; className?: string }> = ({
  text,
  className = '',
}) => {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    try {
      if (window.localStorage.getItem(GESTURE_TIP_STORAGE_KEY) !== '1') {
        setVisible(true);
        const tid = window.setTimeout(() => {
          setVisible(false);
          try {
            window.localStorage.setItem(GESTURE_TIP_STORAGE_KEY, '1');
          } catch {
            // ignore
          }
        }, 6800);
        return () => window.clearTimeout(tid);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  if (!visible) return null;

  const dismiss = () => {
    setVisible(false);
    try {
      window.localStorage.setItem(GESTURE_TIP_STORAGE_KEY, '1');
    } catch {
      // ignore
    }
  };

  return (
    <button
      type="button"
      onClick={dismiss}
      data-gesture-tip="true"
      className={`absolute left-2.5 top-2 sm:left-4 sm:top-3 z-[32] shrink-0 rounded-lg border border-[#D4AF37]/50 bg-[#091711]/92 px-3 py-1 text-[10px] sm:text-[11px] font-semibold text-[#F5E0A3] shadow-lg hover:bg-[#10261C] whitespace-nowrap transition-opacity ${className}`}
    >
      {text} ×
    </button>
  );
};

/**
 * Subtle animated opponent Tell badge displayed next to an active opponent's avatar after >= 3s.
 */
export const OpponentTellIndicator: React.FC<{
  kind: 'sweat' | 'peek' | 'chip';
  className?: string;
}> = ({ kind, className = '' }) => {
  const { fxLevel } = useFxLevel();
  if (fxLevel === 'off') return null;

  if (kind === 'sweat') {
    return (
      <span
        aria-hidden="true"
        data-opponent-tell="sweat"
        className={`animate-tell-sweat pointer-events-none absolute -right-2 -top-2 z-30 text-sm drop-shadow-[0_2px_4px_rgba(0,0,0,0.8)] ${className}`}
      >
        💧
      </span>
    );
  }
  if (kind === 'peek') {
    return (
      <span
        aria-hidden="true"
        data-opponent-tell="peek"
        className={`animate-tell-bob pointer-events-none absolute -right-2 -top-2 z-30 rounded-full border border-[#F5E0A3]/45 bg-black/80 px-1 py-0.5 text-[10px] leading-none shadow-md ${className}`}
      >
        👀
      </span>
    );
  }
  return (
    <span
      aria-hidden="true"
      data-opponent-tell="chip"
      className={`animate-tell-bob pointer-events-none absolute -left-2 -top-2 z-30 inline-flex items-center gap-[1px] rounded-full border border-[#D4AF37]/45 bg-black/80 px-1 py-0.5 shadow-md ${className}`}
    >
      <span className="inline-block h-1.5 w-1.5 rounded-full bg-[#D4AF37]" />
      <span className="inline-block h-1.5 w-1.5 rounded-full bg-[#F5F2EB]" />
    </span>
  );
};

/**
 * Interactive local-only Hero Chip Trick riffle stack ("찰칵찰칵").
 * Tapping while NOT hero's turn (or waiting) plays a tactile 5-chip shuffle animation with zero game state change.
 */
export const ChipTrickStack: React.FC<{
  enabled: boolean;
  pan?: number;
  className?: string;
}> = ({ enabled, pan = 0, className = '' }) => {
  const [trickNonce, setTrickNonce] = useState(0);
  const [active, setActive] = useState(false);

  useEffect(() => {
    if (!active) return;
    const tid = window.setTimeout(() => setActive(false), 540);
    return () => window.clearTimeout(tid);
  }, [active, trickNonce]);

  const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (!enabled) return;
    pokerSound.unlock();
    pokerSound.playChipTrick(pan);
    setTrickNonce((n) => n + 1);
    setActive(true);
  };

  const chipColors = ['#D4AF37', '#C81E2B', '#1F2937', '#0284C7', '#D4AF37'];

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={!enabled}
      data-chip-trick="true"
      title={enabled ? '칩 셔플 장난치기 (대기 중)' : '칩 스택'}
      aria-label="칩 셔플 장난치기"
      className={`relative inline-flex h-4 w-4 shrink-0 items-end justify-center focus:outline-none ${
        enabled ? 'cursor-pointer hover:scale-110 active:scale-95 transition-transform' : 'cursor-default opacity-80'
      } ${className}`}
    >
      {chipColors.map((color, idx) => (
        <span
          key={`${trickNonce}-${idx}`}
          className={active ? 'animate-chip-trick-disc' : ''}
          style={
            {
              position: 'absolute',
              bottom: idx * 2.2,
              left: 1,
              width: 13,
              height: 4.5,
              borderRadius: '999px',
              backgroundColor: color,
              border: '1px solid rgba(255,248,220,0.85)',
              boxShadow: '0 1px 2px rgba(0,0,0,0.7)',
              '--trick-x': `${idx % 2 === 0 ? -5 : 5}px`,
              '--trick-y': `${-7 - (idx % 3) * 2}px`,
              '--trick-delay': `${idx * 34}ms`,
            } as React.CSSProperties
          }
        />
      ))}
    </button>
  );
};

/**
 * Header toggle for Web Audio synthesized VIP lounge ambience (default OFF).
 */
export const LoungeAudioToggle: React.FC<{
  muted: boolean;
  tone?: 'emerald' | 'crimson';
  className?: string;
}> = ({ muted, tone = 'emerald', className = '' }) => {
  const [enabled, setEnabled] = useState<boolean>(() => pokerSound.getLoungeAmbience());

  useEffect(() => {
    pokerSound.syncLoungeAmbienceState();
  }, [muted]);

  const toggle = () => {
    pokerSound.unlock();
    const next = !enabled;
    setEnabled(next);
    pokerSound.setLoungeAmbience(next);
  };

  const activeCls =
    tone === 'crimson'
      ? enabled
        ? 'border-[#F59E0B]/60 bg-[#3B160B]/90 text-[#FDE68A]'
        : 'border-white/15 bg-[#200C10] text-[#B5989F]'
      : enabled
        ? 'border-[#D4AF37]/60 bg-[#1B2B1F]/90 text-[#F5E0A3]'
        : 'border-white/15 bg-[#0E1B16] text-[#8D9C94]';

  return (
    <button
      type="button"
      data-lounge-toggle="true"
      data-lounge-on={enabled ? 'true' : 'false'}
      onClick={toggle}
      aria-label={`라운지 배경음 ${enabled ? '끄기' : '켜기'}`}
      title="라운지 배경음 ON/OFF (기본 꺼짐)"
      className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 short:py-1 short:px-1.5 text-[11px] sm:text-xs font-bold transition-colors whitespace-nowrap hover:brightness-110 active:scale-95 ${activeCls} ${className}`}
    >
      <Coffee className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span className="hidden md:inline">라운지 {enabled ? 'ON' : 'OFF'}</span>
    </button>
  );
};
