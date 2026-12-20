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
        background:
          'radial-gradient(ellipse 56% 48% at 50% 48%, rgba(255,244,200,0.06) 0%, rgba(0,0,0,0.22) 48%, rgba(0,0,0,0.72) 100%)',
      }}
    />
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
