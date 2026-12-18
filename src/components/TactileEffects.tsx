import React from 'react';
import type { HwatuCard } from '../games/hwatuDeck';
import type { Card } from '../poker/types';
import { HwatuCardView } from './HwatuCardView';
import { PlayingCard } from './PlayingCard';

interface ImpactBurstProps {
  burstKey: string | number;
  label?: string;
  tone?: 'gold' | 'emerald' | 'crimson' | 'orange';
  heavy?: boolean;
  className?: string;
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
}) => {
  const palette = TONE_STYLE[tone];
  return (
    <div
      key={burstKey}
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 z-30 flex items-center justify-center overflow-visible ${className}`}
    >
      {/* Expanding felt shockwave ring */}
      <span
        className={`animate-impact-ring absolute ${heavy ? 'h-16 w-16 border-2' : 'h-12 w-12 border'} rounded-full ${palette.ring}`}
      />
      {heavy && (
        <span
          className={`animate-impact-ring absolute h-10 w-10 rounded-full border ${palette.ring}`}
          style={{ animationDelay: '70ms' }}
        />
      )}

      {/* Radial spark particles */}
      {SPARK_ANGLES.map((angle) => (
        <span
          key={angle}
          className={`animate-impact-spark absolute ${heavy ? 'h-2 w-1' : 'h-1.5 w-1'} rounded-full ${palette.spark}`}
          style={{ '--spark-angle': `${angle}deg` } as React.CSSProperties}
        />
      ))}

      {/* Optional crisp comic sound/impact cue ("탁!", "짝!", "오픈!") */}
      {label && (
        <span
          className={`animate-impact-word relative -top-5 rounded-md border px-2 py-0.5 text-[11px] sm:text-xs font-black tracking-tight shadow-lg whitespace-nowrap ${palette.bg} ${palette.text}`}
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
          <span
            aria-hidden="true"
            className="animate-card-sheen pointer-events-none absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-transparent via-white/55 to-transparent"
            style={{ animationDelay: `${delayMs + 130}ms` }}
          />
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
          <span
            aria-hidden="true"
            className="animate-card-sheen pointer-events-none absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-transparent via-amber-100/55 to-transparent"
            style={{ animationDelay: `${delayMs + 120}ms` }}
          />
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
