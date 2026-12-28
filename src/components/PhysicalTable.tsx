import React, { useEffect, useState } from 'react';
import { getSeatChipStackSpec } from '../utils/casinoStageLogic';
import { useFxLevel } from '../utils/fxSettings';

type FeltVariant = 'emerald' | 'crimson' | 'blackjack';

export const PhysicalFeltLayers: React.FC<{
  variant?: FeltVariant;
}> = ({ variant = 'emerald' }) => {
  const { fxLevel } = useFxLevel();
  if (fxLevel === 'off') return null;

  const weaveClass =
    variant === 'crimson' ? 'casino-hwatu-weave' : 'casino-felt-weave';
  const lampClass =
    variant === 'crimson' ? 'casino-lamp-falloff-crimson' : 'casino-lamp-falloff';

  return (
    <>
      <div aria-hidden="true" className={`pointer-events-none absolute inset-0 ${weaveClass}`} />
      <div aria-hidden="true" className={`pointer-events-none absolute inset-0 ${lampClass}`} />
      {variant === 'emerald' && (
        <>
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 casino-felt-spotlight" />
          <div aria-hidden="true" className="pointer-events-none absolute inset-[11%] rounded-[46%] casino-betting-arc" />
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 casino-felt-vignette" />
        </>
      )}
      <div aria-hidden="true" className="pointer-events-none absolute inset-[7px] rounded-[inherit] casino-brass-inlay" />
    </>
  );
};

export const TurnSpotlight: React.FC<{
  xPct: number;
  yPct: number;
  active: boolean;
}> = ({ xPct, yPct, active }) => {
  const { fxLevel } = useFxLevel();
  if (!active || fxLevel === 'off') return null;
  const strength = fxLevel === 'high' ? 0.46 : 0.28;

  return (
    <div
      aria-hidden="true"
      data-turn-spotlight="true"
      className="pointer-events-none absolute inset-0 z-[6] transition-[background] duration-500 ease-out"
      style={{
        background: `radial-gradient(ellipse 28% 26% at ${xPct}% ${yPct}%, rgba(255, 228, 150, ${strength}) 0%, rgba(245, 196, 66, ${strength * 0.42}) 34%, transparent 70%)`,
      }}
    />
  );
};

export const DealerShoe: React.FC<{
  variant?: 'playing' | 'hwatu';
  placement?: 'rail' | 'inline';
  className?: string;
}> = ({ variant = 'playing', placement = 'rail', className = '' }) => {
  const { fxLevel } = useFxLevel();
  if (fxLevel === 'off') return null;
  const hwatu = variant === 'hwatu';
  const placeCls =
    placement === 'inline'
      ? 'relative z-[8] flex items-end gap-1.5'
      : `pointer-events-none absolute z-[24] flex items-end gap-1.5 ${
          className || 'left-[22%] top-0 max-sm:hidden sm:left-[29%] sm:top-1'
        }`;

  return (
    <div
      aria-hidden="true"
      data-dealer-shoe={variant}
      className={placeCls}
    >
      <div
        className={`relative h-8 w-11 sm:h-10 sm:w-14 rounded-[5px] border shadow-[0_8px_16px_rgba(0,0,0,0.55)] ${
          hwatu
            ? 'border-[#F59E0B]/55 bg-gradient-to-br from-[#9F1239] via-[#7F1D1D] to-[#450A0A]'
            : 'border-[#D4AF37]/55 bg-gradient-to-br from-[#7F1D2C] via-[#4C0D19] to-[#26060D]'
        }`}
      >
        <div className="absolute inset-[3px] rounded-[3px] border border-[#F5E0A3]/30" />
        <div className="absolute -right-1 top-1 h-[86%] w-2 rounded-r-sm bg-black/35" />
        <div className="absolute -right-2 top-1.5 h-[78%] w-2 rounded-r-sm bg-black/25" />
      </div>
      <div className="h-5 w-8 sm:h-6 sm:w-10 rounded-[4px] border border-[#D4AF37]/35 bg-[#1A120C]/85 shadow-inner">
        <div className="mx-auto mt-1 h-1.5 w-5 rounded-full bg-[#D4AF37]/35" />
      </div>
    </div>
  );
};

export const DealerPuck: React.FC<{
  xPct: number;
  yPct: number;
  visible: boolean;
}> = ({ xPct, yPct, visible }) => {
  const { fxLevel } = useFxLevel();
  if (!visible) return null;
  const motion = fxLevel === 'off' ? '' : 'transition-[left,top] duration-500 ease-out';

  return (
    <div
      aria-hidden="true"
      data-dealer-puck="true"
      className={`pointer-events-none absolute z-[12] flex h-6 w-6 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-[#FFF4D2] bg-gradient-to-b from-[#F8E7A8] to-[#C9A227] text-[11px] font-black text-[#1A1208] shadow-[0_4px_10px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.55)] ${motion}`}
      style={{ left: `${xPct}%`, top: `${yPct}%` }}
    >
      D
    </div>
  );
};

function chipPalette(value: number): { body: string; edge: string; rim: string } {
  if (value >= 5000) return { body: '#C89B2B', edge: '#FFF3C4', rim: '#8F6A12' };
  if (value >= 1000) return { body: '#1F2937', edge: '#F3F4F6', rim: '#0B0F17' };
  if (value >= 500) return { body: '#6D28D9', edge: '#EDE9FE', rim: '#4C1D95' };
  if (value >= 100) return { body: '#C81E2B', edge: '#FEE2E2', rim: '#7F1D1D' };
  if (value >= 50) return { body: '#0284C7', edge: '#E0F2FE', rim: '#075985' };
  return { body: '#059669', edge: '#D1FAE5', rim: '#065F46' };
}

export const SeatChipTower: React.FC<{
  chips: number;
  baseUnit?: number;
  compact?: boolean;
}> = ({ chips, baseUnit = 100, compact = false }) => {
  const spec = getSeatChipStackSpec(chips, baseUnit);
  if (spec.totalVisualChips <= 0) return null;
  const size = compact ? 14 : 17;

  return (
    <div
      aria-hidden="true"
      data-seat-chip-tower={spec.totalVisualChips}
      className="pointer-events-none inline-flex items-end -space-x-1.5"
    >
      {spec.columns.map((col, cIdx) => {
        const pal = chipPalette(col.chipValue);
        const step = compact ? 2.2 : 2.6;
        const h = Math.round(size * 0.7) + (col.count - 1) * step;
        return (
          <div key={cIdx} className="relative" style={{ width: size, height: h }}>
            {Array.from({ length: col.count }).map((_, idx) => (
              <span
                key={idx}
                className="absolute left-0 rounded-full"
                style={{
                  bottom: idx * step,
                  width: size,
                  height: Math.round(size * 0.62),
                  background: `radial-gradient(circle at 35% 30%, ${pal.edge}, ${pal.body} 58%, ${pal.rim})`,
                  boxShadow: `0 1px 0 ${pal.rim}, 0 2px 3px rgba(0,0,0,0.55)`,
                  border: `1px dashed ${pal.edge}`,
                }}
              />
            ))}
          </div>
        );
      })}
    </div>
  );
};

export const BlackjackPeekCue: React.FC<{ active: boolean }> = ({ active }) => {
  const { fxLevel } = useFxLevel();
  const [shown, setShown] = useState(false);

  useEffect(() => {
    if (!active || fxLevel === 'off') {
      setShown(false);
      return;
    }
    setShown(true);
    const tid = window.setTimeout(() => setShown(false), fxLevel === 'high' ? 1600 : 900);
    return () => window.clearTimeout(tid);
  }, [active, fxLevel]);

  if (!shown) return null;

  return (
    <div
      aria-hidden="true"
      data-bj-peek="true"
      className="pointer-events-none absolute left-1/2 top-[42%] z-[14] -translate-x-1/2 rounded-full border border-[#F5E0A3]/55 bg-[#1A1208]/88 px-2.5 py-0.5 text-[10px] font-extrabold tracking-wide text-[#FFF4D2] shadow-lg"
    >
      딜러 홀카드 확인…
    </div>
  );
};

export const HwatuSlapDust: React.FC<{ burstKey: number }> = ({ burstKey }) => {
  const { fxLevel } = useFxLevel();
  if (!burstKey || fxLevel === 'off') return null;

  return (
    <div
      key={burstKey}
      aria-hidden="true"
      data-hwatu-slap-dust="true"
      className="pointer-events-none absolute inset-0 z-[16] overflow-hidden rounded-[inherit]"
    >
      <span className="animate-hwatu-slap-ripple absolute left-1/2 top-[58%] h-10 w-10 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[#F5E0A3]/70" />
      {fxLevel === 'high' && (
        <>
          <span className="animate-hwatu-dust absolute left-[46%] top-[56%] h-1.5 w-1.5 rounded-full bg-[#F5E0A3]/70" />
          <span className="animate-hwatu-dust absolute left-[54%] top-[60%] h-1 w-1 rounded-full bg-[#FDE68A]/65" style={{ animationDelay: '40ms' }} />
          <span className="animate-hwatu-dust absolute left-[50%] top-[52%] h-1 w-1 rounded-full bg-[#FECACA]/60" style={{ animationDelay: '70ms' }} />
        </>
      )}
    </div>
  );
};

export const CardSpecularSheen: React.FC<{ x?: number; y?: number }> = ({ x = 38, y = 24 }) => {
  const { fxLevel } = useFxLevel();
  if (fxLevel === 'off') return null;

  return (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]"
      style={{
        background: `radial-gradient(circle at ${x}% ${y}%, rgba(255,255,255,${fxLevel === 'high' ? 0.34 : 0.18}) 0%, transparent 46%)`,
        mixBlendMode: 'screen',
      }}
    />
  );
};
