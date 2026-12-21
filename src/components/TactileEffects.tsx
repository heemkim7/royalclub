import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { HwatuCard } from '../games/hwatuDeck';
import type { Card } from '../poker/types';
import {
  detectStrongDownSwipe,
  resolveHwatuTease,
  resolvePlayingCardTease,
  type SqueezeTeaseLevel,
} from '../utils/casinoStageLogic';
import { useFxLevel } from '../utils/fxSettings';
import { pokerSound } from '../utils/sound';
import { HwatuCardView } from './HwatuCardView';
import { PlayingCard } from './PlayingCard';

interface ImpactBurstProps {
  burstKey: string | number;
  label?: string;
  tone?: 'gold' | 'emerald' | 'crimson' | 'orange';
  heavy?: boolean;
  className?: string;
  labelClassName?: string;
}

const TONE_STYLE: Record<
  NonNullable<ImpactBurstProps['tone']>,
  { ring: string; spark: string; text: string; bg: string }
> = {
  gold: {
    ring: 'border-[#F5E0A3]/85 shadow-[0_0_24px_rgba(245,224,163,0.45)]',
    spark: 'bg-[#F5E0A3]',
    text: 'text-[#FFF4D2]',
    bg: 'bg-[#2A1D06]/90 border-[#F5E0A3]/70',
  },
  emerald: {
    ring: 'border-emerald-300/85 shadow-[0_0_24px_rgba(52,211,153,0.45)]',
    spark: 'bg-emerald-300',
    text: 'text-emerald-100',
    bg: 'bg-[#07261A]/90 border-emerald-400/70',
  },
  crimson: {
    ring: 'border-amber-300/90 shadow-[0_0_26px_rgba(251,191,36,0.5)]',
    spark: 'bg-amber-300',
    text: 'text-amber-100',
    bg: 'bg-[#3B0D12]/92 border-amber-400/75',
  },
  orange: {
    ring: 'border-orange-300/85 shadow-[0_0_24px_rgba(251,146,60,0.45)]',
    spark: 'bg-orange-300',
    text: 'text-orange-100',
    bg: 'bg-[#291206]/92 border-orange-400/70',
  },
};

const SPARK_ANGLES = [0, 60, 120, 180, 240, 300];

/**
 * Lightweight pointer-events-none impact shockwave + spark particles + optional crisp callout.
 * Re-triggers smoothly whenever `burstKey` changes.
 */
export const ImpactBurst: React.FC<ImpactBurstProps> = ({
  burstKey,
  label,
  tone = 'gold',
  heavy = false,
  className = '',
  labelClassName = '-top-5',
}) => {
  const { fxLevel } = useFxLevel();
  if (fxLevel === 'off') return null;

  const palette = TONE_STYLE[tone];
  const isHigh = fxLevel === 'high';

  return (
    <div
      key={burstKey}
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 z-30 flex items-center justify-center overflow-visible ${className}`}
    >
      {/* Expanding felt shockwave ring */}
      <span
        className={`animate-impact-ring absolute ${heavy && isHigh ? 'h-16 w-16 border-2' : 'h-12 w-12 border'} rounded-full ${palette.ring}`}
      />
      {heavy && isHigh && (
        <span
          className={`animate-impact-ring absolute h-10 w-10 rounded-full border ${palette.ring}`}
          style={{ animationDelay: '70ms' }}
        />
      )}

      {/* Radial spark particles */}
      {isHigh &&
        SPARK_ANGLES.map((angle) => (
          <span
            key={angle}
            className={`animate-impact-spark absolute ${heavy ? 'h-2 w-1' : 'h-1.5 w-1'} rounded-full ${palette.spark}`}
            style={{ '--spark-angle': `${angle}deg` } as React.CSSProperties}
          />
        ))}

      {/* Optional crisp comic sound/impact cue ("탁!", "짝!", "오픈!") */}
      {label && (
        <span
          className={`animate-impact-word relative ${labelClassName} rounded-md border px-2 py-0.5 text-[11px] sm:text-xs font-black tracking-tight shadow-lg whitespace-nowrap ${palette.bg} ${palette.text}`}
        >
          {label}
        </span>
      )}
    </div>
  );
};

interface FlipCard3DProps {
  card?: Card | null;
  faceDown?: boolean;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  fourColor?: boolean;
  highlighted?: boolean;
  dimmed?: boolean;
  flipKey?: string | number;
  delayMs?: number;
  clickable?: boolean;
  onClick?: () => void;
  className?: string;
}

/**
 * True two-sided 3D Playing Card flip (Card Back -> Card Front + diagonal sheen sweep).
 */
export const FlipCard3D: React.FC<FlipCard3DProps> = ({
  card,
  faceDown = false,
  size = 'md',
  fourColor = false,
  highlighted = false,
  dimmed = false,
  flipKey,
  delayMs = 0,
  clickable = false,
  onClick,
  className = '',
}) => {
  const { fxLevel } = useFxLevel();

  if (faceDown || !card) {
    const node = <PlayingCard faceDown size={size} dimmed={dimmed} className={className} />;
    if (clickable && onClick) {
      return (
        <button
          type="button"
          onClick={onClick}
          aria-label="카드 뒤집어 보기"
          className="cursor-pointer transition-transform active:scale-95 hover:-translate-y-1 focus:outline-none"
        >
          {node}
        </button>
      );
    }
    return node;
  }

  if (fxLevel === 'off') {
    const staticCard = (
      <PlayingCard
        card={card}
        size={size}
        fourColor={fourColor}
        highlighted={highlighted}
        dimmed={dimmed}
        className={className}
      />
    );
    if (clickable && onClick) {
      return (
        <button type="button" onClick={onClick} aria-label="내 카드 뒤집기" className="cursor-pointer focus:outline-none">
          {staticCard}
        </button>
      );
    }
    return staticCard;
  }

  const inner = (
    <div className="card-flip-perspective inline-block">
      <div
        key={flipKey ?? `${card.rank}-${card.suit}`}
        className="card-flip-inner"
        style={{ animationDelay: `${delayMs}ms` }}
      >
        {/* Front Face */}
        <div className="card-flip-face relative overflow-hidden rounded-[9px]">
          <PlayingCard
            card={card}
            size={size}
            fourColor={fourColor}
            highlighted={highlighted}
            dimmed={dimmed}
            className={className}
          />
          {fxLevel === 'high' && (
            <span
              aria-hidden="true"
              className="animate-card-sheen pointer-events-none absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-transparent via-white/55 to-transparent"
              style={{ animationDelay: `${delayMs + 130}ms` }}
            />
          )}
        </div>
        {/* Back Face visible during first half of 180deg -> 0deg flip */}
        <div className="card-flip-back">
          <PlayingCard faceDown size={size} />
        </div>
      </div>
    </div>
  );

  if (clickable && onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-label="내 카드 뒤집기/쪼기"
        className="cursor-pointer transition-transform active:scale-95 hover:-translate-y-1 focus:outline-none"
      >
        {inner}
      </button>
    );
  }
  return inner;
};

interface FlipHwatu3DProps {
  card?: HwatuCard | null;
  faceDown?: boolean;
  size?: '2xs' | 'xs' | 'sm' | 'md' | 'lg';
  highlighted?: boolean;
  dimmed?: boolean;
  flipKey?: string | number;
  delayMs?: number;
  clickable?: boolean;
  onClick?: () => void;
  className?: string;
}

/**
 * True two-sided 3D Hwatu Card flip (Crimson Back -> Hwatu Front + gloss sheen).
 */
export const FlipHwatu3D: React.FC<FlipHwatu3DProps> = ({
  card,
  faceDown = false,
  size = 'md',
  highlighted = false,
  dimmed = false,
  flipKey,
  delayMs = 0,
  clickable = false,
  onClick,
  className = '',
}) => {
  const { fxLevel } = useFxLevel();

  if (faceDown || !card) {
    const node = <HwatuCardView faceDown size={size} dimmed={dimmed} className={className} />;
    if (clickable && onClick) {
      return (
        <button
          type="button"
          onClick={onClick}
          aria-label="화투패 뒤집어 보기"
          className="cursor-pointer transition-transform active:scale-95 hover:-translate-y-1 focus:outline-none"
        >
          {node}
        </button>
      );
    }
    return node;
  }

  if (fxLevel === 'off') {
    const staticCard = (
      <HwatuCardView
        card={card}
        size={size}
        highlighted={highlighted}
        dimmed={dimmed}
        className={className}
      />
    );
    if (clickable && onClick) {
      return (
        <button type="button" onClick={onClick} aria-label={`${card.month}월 패 뒤집기`} className="cursor-pointer focus:outline-none">
          {staticCard}
        </button>
      );
    }
    return staticCard;
  }

  const inner = (
    <div className="card-flip-perspective inline-block">
      <div
        key={flipKey ?? card.id}
        className="card-flip-inner"
        style={{ animationDelay: `${delayMs}ms` }}
      >
        <div className="card-flip-face relative overflow-hidden rounded-[7px]">
          <HwatuCardView
            card={card}
            size={size}
            highlighted={highlighted}
            dimmed={dimmed}
            className={className}
          />
          {fxLevel === 'high' && (
            <span
              aria-hidden="true"
              className="animate-card-sheen pointer-events-none absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-transparent via-amber-100/55 to-transparent"
              style={{ animationDelay: `${delayMs + 120}ms` }}
            />
          )}
        </div>
        <div className="card-flip-back">
          <HwatuCardView faceDown size={size} />
        </div>
      </div>
    </div>
  );

  if (clickable && onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-label={`${card.month}월 패 뒤집기/쪼기`}
        className="cursor-pointer transition-transform active:scale-95 hover:-translate-y-1 focus:outline-none"
      >
        {inner}
      </button>
    );
  }
  return inner;
};

interface SqueezeWrapperProps {
  front: React.ReactNode;
  back: React.ReactNode;
  revealed: boolean;
  onRevealChange: (revealed: boolean) => void;
  isHwatu?: boolean;
  showHint?: boolean;
  hintText?: string;
  ariaLabel?: string;
  className?: string;
  resetKey?: string | number;
  allowToggleBack?: boolean;
  onStrongSlam?: () => void;
  teaseLevel?: SqueezeTeaseLevel;
}

/**
 * Interactive tactile "패 쪼기 (Squeeze)" wrapper.
 * - Hold (>150ms) or drag upward to slowly curl the card back and peek underneath.
 * - Quick single tap reveals immediately with a crisp 3D flip + slap sound.
 * - Pure GPU transform/opacity curl shadow + touch-action: none for smooth mobile use.
 */
const SqueezeCardSurface: React.FC<SqueezeWrapperProps> = ({
  front,
  back,
  revealed,
  onRevealChange,
  isHwatu = false,
  showHint = false,
  hintText = '↑ 쪼기',
  ariaLabel = '카드 쪼기 또는 탭하여 공개',
  className = '',
  resetKey,
  allowToggleBack = true,
  onStrongSlam,
  teaseLevel = 'none',
}) => {
  const { fxLevel } = useFxLevel();
  const [peel, setPeel] = useState(0); // 0 = fully hidden, 1 = fully peeled open
  const [dragging, setDragging] = useState(false);
  const [flipNonce, setFlipNonce] = useState(0);
  const [slammed, setSlammed] = useState(false);

  const downAtRef = useRef<number>(0);
  const startXRef = useRef<number>(0);
  const startYRef = useRef<number>(0);
  const maxDragRef = useRef<number>(0);
  const peelRef = useRef<number>(0);
  const rafRef = useRef<number | null>(null);
  const holdTimerRef = useRef<number | null>(null);
  const lastSoundBucketRef = useRef<number>(-1);
  const lastTeaseStageRef = useRef<number>(0);
  const pointerActiveRef = useRef(false);

  const stopTimers = useCallback(() => {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  useEffect(() => {
    return stopTimers;
  }, [stopTimers]);

  useEffect(() => {
    stopTimers();
    peelRef.current = 0;
    setPeel(0);
    setDragging(false);
    pointerActiveRef.current = false;
  }, [resetKey, revealed, stopTimers]);

  const revealWithSnap = useCallback(() => {
    stopTimers();
    peelRef.current = 0;
    setPeel(0);
    setDragging(false);
    pointerActiveRef.current = false;
    pokerSound.unlock();
    pokerSound.playCardSlap(isHwatu);
    setFlipNonce((n) => n + 1);
    onRevealChange(true);
  }, [isHwatu, onRevealChange, stopTimers]);

  const updatePeel = useCallback(
    (nextVal: number) => {
      const clamped = Math.max(0, Math.min(1, nextVal));
      peelRef.current = clamped;
      setPeel(clamped);
      const bucket = Math.floor(clamped * 5);
      if (bucket !== lastSoundBucketRef.current && clamped > 0.08 && clamped < 0.96) {
        lastSoundBucketRef.current = bucket;
        pokerSound.playCardSlideSqueeze(clamped);
      }
      // Movie-style escalating heartbeat/tease checkpoints at 35%, 65%, 85%
      const stage = clamped >= 0.85 ? 3 : clamped >= 0.65 ? 2 : clamped >= 0.35 ? 1 : 0;
      if (stage > lastTeaseStageRef.current) {
        lastTeaseStageRef.current = stage;
        pokerSound.playSqueezeTick(clamped, teaseLevel);
      } else if (stage === 0) {
        lastTeaseStageRef.current = 0;
      }
    },
    [teaseLevel]
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (revealed) return;
    if (fxLevel === 'off') {
      revealWithSnap();
      return;
    }
    e.currentTarget.setPointerCapture?.(e.pointerId);
    pokerSound.unlock();
    pointerActiveRef.current = true;
    downAtRef.current = performance.now();
    startXRef.current = e.clientX;
    startYRef.current = e.clientY;
    maxDragRef.current = 0;
    lastSoundBucketRef.current = -1;
    setDragging(true);

    // Hold-to-squeeze: after 155ms without releasing, slowly curl the card upward for suspense!
    stopTimers();
    holdTimerRef.current = window.setTimeout(() => {
      if (!pointerActiveRef.current || maxDragRef.current > 10) return;
      const startTime = performance.now();
      const basePeel = peelRef.current;
      const step = (now: number) => {
        if (!pointerActiveRef.current) return;
        const elapsed = (now - startTime) / 1000;
        // Ease up to 0.88 so player feels real edge tension before snapping open on release
        const target = Math.min(0.88, basePeel + elapsed * 0.72);
        updatePeel(target);
        if (target < 0.88) {
          rafRef.current = window.requestAnimationFrame(step);
        }
      };
      rafRef.current = window.requestAnimationFrame(step);
    }, 155);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!pointerActiveRef.current || revealed) return;
    const dyUp = startYRef.current - e.clientY;
    maxDragRef.current = Math.max(maxDragRef.current, Math.abs(dyUp));
    if (maxDragRef.current > 8) {
      stopTimers(); // User is actively dragging; drive peel directly by finger/mouse
      const progress = Math.max(0, Math.min(1, dyUp / 78));
      updatePeel(progress);
    }
  };

  const handlePointerFinish = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!pointerActiveRef.current || revealed) return;
    pointerActiveRef.current = false;
    e.currentTarget.releasePointerCapture?.(e.pointerId);
    stopTimers();
    setDragging(false);

    const elapsedMs = performance.now() - downAtRef.current;
    const dx = e.clientX - startXRef.current;
    const dyDown = e.clientY - startYRef.current;
    if (onStrongSlam && detectStrongDownSwipe(dx, dyDown, elapsedMs)) {
      peelRef.current = 0;
      setPeel(0);
      setSlammed(true);
      setFlipNonce((n) => n + 1);
      pokerSound.unlock();
      pokerSound.playHwatuSlap(true);
      try {
        navigator.vibrate?.(35);
      } catch {
        // ignore unsupported vibrate
      }
      onStrongSlam();
      onRevealChange(true);
      return;
    }

    const wasQuickTap = elapsedMs < 240 && maxDragRef.current < 12;
    if (wasQuickTap || peelRef.current >= 0.45) {
      setSlammed(false);
      revealWithSnap();
    } else {
      peelRef.current = 0;
      setPeel(0);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (revealed) {
        if (allowToggleBack) onRevealChange(false);
      } else {
        revealWithSnap();
      }
    }
  };

  if (revealed) {
    return (
      <div
        role="button"
        tabIndex={0}
        aria-label={allowToggleBack ? '카드 다시 덮기' : '공개된 카드'}
        onClick={() => {
          if (!allowToggleBack) return;
          pokerSound.unlock();
          pokerSound.playHwatuToss(true);
          onRevealChange(false);
        }}
        onKeyDown={handleKeyDown}
        className={`relative inline-block cursor-pointer focus:outline-none ${className}`}
      >
        {fxLevel === 'off' ? (
          front
        ) : (
          <div className="card-flip-perspective inline-block">
            <div
              key={`sq-open-${resetKey ?? ''}-${flipNonce}`}
              className={slammed ? 'animate-hwatu-slam-down' : 'card-flip-inner-fast'}
            >
              <div className="card-flip-face relative overflow-hidden rounded-[8px]">
                {front}
                {fxLevel === 'high' && (
                  <span
                    aria-hidden="true"
                    className="animate-card-sheen pointer-events-none absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-transparent via-white/55 to-transparent"
                  />
                )}
                {fxLevel === 'high' && (teaseLevel === 'gold' || teaseLevel === 'crimson') && (
                  <span
                    aria-hidden="true"
                    className={`pointer-events-none absolute inset-0 rounded-[inherit] border-2 ${
                      teaseLevel === 'gold'
                        ? 'border-[#FDE047]/80 shadow-[inset_0_0_16px_rgba(250,204,21,0.5)]'
                        : 'border-[#FB7185]/70 shadow-[inset_0_0_14px_rgba(244,63,94,0.38)]'
                    }`}
                  />
                )}
                {fxLevel === 'high' && teaseLevel === 'dull' && (
                  <span
                    aria-hidden="true"
                    className="animate-dull-puff pointer-events-none absolute inset-0 rounded-[inherit] bg-gradient-to-t from-slate-500/35 via-slate-300/20 to-transparent"
                  />
                )}
              </div>
              <div className="card-flip-back">{back}</div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // Hidden / active squeezing state
  const liftPct = peel * 86;
  const curlDeg = peel * 58;
  const shadowOpacity = Math.min(0.68, peel * 0.85);

  return (
    <div
      role="button"
      tabIndex={0}
      data-squeeze-card="true"
      data-squeeze-peel={peel.toFixed(2)}
      aria-label={ariaLabel}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerFinish}
      onPointerCancel={handlePointerFinish}
      onKeyDown={handleKeyDown}
      style={{ touchAction: 'none', perspective: '460px' }}
      className={`relative inline-block cursor-grab active:cursor-grabbing select-none rounded-[8px] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F5E0A3] ${className}`}
    >
      {/* Revealed face underneath (gradually uncovered from the bottom upward) */}
      <div className="relative overflow-hidden rounded-[inherit]">
        {front}
        {/* Dynamic cast shadow from the curling card back */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/80 via-black/35 to-transparent"
          style={{
            opacity: shadowOpacity,
            transform: `translateY(${Math.max(-20, -peel * 70)}%)`,
            transition: dragging ? 'none' : 'opacity 180ms ease, transform 220ms cubic-bezier(0.22,1,0.36,1)',
          }}
        />
      </div>

      {/* Sliding & curling card back layer on top */}
      <div
        className="pointer-events-none absolute inset-0 origin-top overflow-hidden rounded-[inherit]"
        style={{
          transform: `translate3d(0, -${liftPct}%, ${peel * 14}px) rotateX(${curlDeg}deg)`,
          transition: dragging ? 'none' : 'transform 240ms cubic-bezier(0.22, 1, 0.36, 1)',
          boxShadow: peel > 0.05 ? `0 ${Math.round(peel * 18)}px ${Math.round(peel * 26)}px rgba(0,0,0,0.68)` : undefined,
        }}
      >
        {back}
        {/* Curled paper edge highlight + movie-style premium glow leak while squeezing */}
        <div
          aria-hidden="true"
          className={`absolute inset-x-0 bottom-0 h-3 ${
            teaseLevel === 'gold' && peel >= 0.35
              ? 'animate-squeeze-glow bg-gradient-to-t from-[#FDE047]/95 via-[#F59E0B]/65 to-transparent shadow-[0_6px_18px_rgba(250,204,21,0.85)]'
              : teaseLevel === 'crimson' && peel >= 0.35
                ? 'animate-squeeze-glow bg-gradient-to-t from-[#FB7185]/90 via-[#E11D48]/55 to-transparent shadow-[0_6px_16px_rgba(244,63,94,0.72)]'
                : 'bg-gradient-to-t from-white/55 via-[#FDE68A]/35 to-transparent'
          }`}
          style={{ opacity: peel > 0.04 ? Math.min(1, peel * 1.45) : 0 }}
        />
      </div>
      {/* Ambient aura under curling lip when peeking a premium card */}
      {fxLevel === 'high' && peel >= 0.38 && (teaseLevel === 'gold' || teaseLevel === 'crimson') && (
        <div
          aria-hidden="true"
          data-squeeze-tease={teaseLevel}
          className="animate-squeeze-glow pointer-events-none -inset-1 absolute rounded-[10px]"
          style={{
            boxShadow:
              teaseLevel === 'gold'
                ? `0 0 ${Math.round(14 + peel * 18)}px rgba(250, 204, 21, 0.72)`
                : `0 0 ${Math.round(12 + peel * 15)}px rgba(244, 63, 94, 0.58)`,
          }}
        />
      )}

      {/* Crisp non-blocking squeeze cue */}
      {showHint && peel < 0.12 && (
        <span
          aria-hidden="true"
          className="animate-squeeze-hint pointer-events-none absolute bottom-[calc(100%+3px)] left-1/2 z-20 -translate-x-1/2 whitespace-nowrap rounded border border-[#F5E0A3]/75 bg-black/88 px-1.5 py-[1px] text-[9px] font-extrabold text-[#FFF3CC] shadow-md"
        >
          {hintText}
        </span>
      )}
    </div>
  );
};

interface SqueezePlayingCardProps {
  card: Card;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  fourColor?: boolean;
  highlighted?: boolean;
  dimmed?: boolean;
  revealed: boolean;
  onRevealChange: (revealed: boolean) => void;
  showHint?: boolean;
  hintText?: string;
  resetKey?: string | number;
  className?: string;
}

export const SqueezePlayingCard: React.FC<SqueezePlayingCardProps> = ({
  card,
  size = 'md',
  fourColor = false,
  highlighted = false,
  dimmed = false,
  revealed,
  onRevealChange,
  showHint = false,
  hintText = '↑ 쪼기',
  resetKey,
  className = '',
}) => {
  return (
    <SqueezeCardSurface
      front={
        <PlayingCard
          card={card}
          size={size}
          fourColor={fourColor}
          highlighted={highlighted}
          dimmed={dimmed}
          className={className}
        />
      }
      back={<PlayingCard faceDown size={size} dimmed={dimmed} className={className} />}
      revealed={revealed}
      onRevealChange={onRevealChange}
      isHwatu={false}
      showHint={showHint}
      hintText={hintText}
      resetKey={resetKey}
      teaseLevel={resolvePlayingCardTease(card.rank)}
      ariaLabel="내 히든 카드 쪼기 또는 탭해서 공개"
    />
  );
};

interface SqueezeHwatuCardProps {
  card: HwatuCard;
  size?: '2xs' | 'xs' | 'sm' | 'md' | 'lg';
  highlighted?: boolean;
  dimmed?: boolean;
  revealed: boolean;
  onRevealChange: (revealed: boolean) => void;
  showHint?: boolean;
  hintText?: string;
  resetKey?: string | number;
  className?: string;
  onStrongSlam?: () => void;
}

export const SqueezeHwatuCard: React.FC<SqueezeHwatuCardProps> = ({
  card,
  size = 'sm',
  highlighted = false,
  dimmed = false,
  revealed,
  onRevealChange,
  showHint = false,
  hintText = '↑ 쪼기',
  resetKey,
  className = '',
  onStrongSlam,
}) => {
  return (
    <SqueezeCardSurface
      front={
        <HwatuCardView
          card={card}
          size={size}
          highlighted={highlighted}
          dimmed={dimmed}
          className={className}
        />
      }
      back={<HwatuCardView faceDown size={size} dimmed={dimmed} className={className} />}
      revealed={revealed}
      onRevealChange={onRevealChange}
      isHwatu
      showHint={showHint}
      hintText={hintText}
      resetKey={resetKey}
      ariaLabel={`${card.month}월 화투패 쪼기 또는 탭해서 공개`}
      onStrongSlam={onStrongSlam}
      teaseLevel={resolveHwatuTease(card)}
    />
  );
};
