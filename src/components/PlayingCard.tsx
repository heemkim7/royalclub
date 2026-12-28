import React from 'react';
import { rankToLabel } from '../poker/evaluator';
import type { Card, Suit } from '../poker/types';
import { HOLDEM_CARD_BLACK, HOLDEM_CARD_RED } from '../utils/holdemTablePolish';
import { CardSpecularSheen } from './PhysicalTable';

export type PlayingCardSize = 'xs' | 'sm' | 'md' | 'lg' | 'hand' | 'reveal';

interface PlayingCardProps {
  card?: Card | null;
  faceDown?: boolean;
  size?: PlayingCardSize;
  fourColor?: boolean;
  highlighted?: boolean;
  dimmed?: boolean;
  className?: string;
}

const SIZE_CLASSES: Record<PlayingCardSize, string> = {
  xs: 'w-9 h-[50px] short:w-7 short:h-10 rounded-[5px]',
  sm: 'w-12 h-[68px] short:w-9 short:h-[50px] rounded-[6px]',
  md: 'w-[54px] h-[76px] sm:w-[70px] sm:h-[98px] short:w-11 short:h-[62px] rounded-[8px]',
  lg: 'w-[64px] h-[90px] sm:w-[76px] sm:h-[106px] short:w-12 short:h-[68px] rounded-[9px]',
  hand: 'w-[48px] h-[68px] sm:w-[70px] sm:h-[98px] short:w-11 short:h-[62px] rounded-[7px] sm:rounded-[8px]',
  reveal: 'w-[44px] h-[62px] sm:w-[68px] sm:h-[94px] short:w-11 short:h-[62px] rounded-[7px]',
};

const RANK_TEXT_SIZE: Record<PlayingCardSize, string> = {
  xs: 'text-[13px] short:text-[11px] leading-none',
  sm: 'text-[16px] short:text-[13px] leading-none',
  md: 'text-[19px] sm:text-[21px] short:text-[15px] leading-none',
  lg: 'text-[20px] sm:text-[23px] short:text-[16px] leading-none',
  hand: 'text-[15px] sm:text-[21px] short:text-[15px] leading-none',
  reveal: 'text-[17px] sm:text-[21px] short:text-[15px] leading-none',
};

const CORNER_PIP_SIZE: Record<PlayingCardSize, string> = {
  xs: 'w-2.5 h-2.5 short:w-2 short:h-2',
  sm: 'w-3.5 h-3.5 short:w-2.5 short:h-2.5',
  md: 'w-4 h-4 sm:w-[18px] sm:h-[18px] short:w-3 short:h-3',
  lg: 'w-4 h-4 sm:w-5 sm:h-5 short:w-3 short:h-3',
  hand: 'w-3 h-3 sm:w-[18px] sm:h-[18px] short:w-3 short:h-3',
  reveal: 'w-3.5 h-3.5 sm:w-[18px] sm:h-[18px] short:w-3 short:h-3',
};

const CENTER_PIP_SIZE: Record<PlayingCardSize, string> = {
  xs: 'w-4 h-4 short:w-3 short:h-3',
  sm: 'w-6 h-6 short:w-4 short:h-4',
  md: 'w-8 h-8 sm:w-9 sm:h-9 short:w-5 short:h-5',
  lg: 'w-8 h-8 sm:w-10 sm:h-10 short:w-6 short:h-6',
  hand: 'w-6 h-6 sm:w-9 sm:h-9 short:w-5 short:h-5',
  reveal: 'w-7 h-7 sm:w-9 sm:h-9 short:w-5 short:h-5',
};

function getSuitColor(suit: Suit, fourColor: boolean): string {
  if (suit === 'h') return HOLDEM_CARD_RED;
  if (suit === 's') return HOLDEM_CARD_BLACK;
  if (suit === 'd') return fourColor ? '#1D4ED8' : HOLDEM_CARD_RED;
  return fourColor ? '#0F7A43' : HOLDEM_CARD_BLACK;
}

function SuitIcon({ suit, className }: { suit: Suit; className?: string }) {
  switch (suit) {
    case 's':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M12 2C9 6.5 4 9.5 4 14a4.5 4.5 0 0 0 7.2 3.6c-.2 1.8-.9 3.3-2.2 4.4h6c-1.3-1.1-2-2.6-2.2-4.4A4.5 4.5 0 0 0 20 14c0-4.5-5-7.5-8-12Z" />
        </svg>
      );
    case 'h':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
        </svg>
      );
    case 'd':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M12 2L20.5 12L12 22L3.5 12L12 2Z" />
        </svg>
      );
    case 'c':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M12 2.5a4.2 4.2 0 0 0-3.3 6.8A4.3 4.3 0 0 0 4 13.5a4.3 4.3 0 0 0 6.9 3.4c-.3 1.7-.9 3.3-2 4.6h6.2c-1.1-1.3-1.7-2.9-2-4.6A4.3 4.3 0 0 0 20 13.5a4.3 4.3 0 0 0-4.7-4.2A4.2 4.2 0 0 0 12 2.5Z" />
        </svg>
      );
  }
}

export const PlayingCard: React.FC<PlayingCardProps> = ({
  card,
  faceDown = false,
  size = 'md',
  fourColor = false,
  highlighted = false,
  dimmed = false,
  className = '',
}) => {
  const sizeCls = SIZE_CLASSES[size];

  if (faceDown || !card) {
    return (
      <div
        className={`relative overflow-hidden border border-[#D4AF37]/55 bg-[#5C0F1B] shadow-[0_8px_16px_rgba(0,0,0,0.55),0_2px_0_rgba(0,0,0,0.35)] select-none ${sizeCls} ${
          dimmed ? 'opacity-45' : ''
        } ${className}`}
        aria-label="뒷면 카드"
      >
        <img
          src="/src/assets/images/card_back_vegas_gold_1796958820494.jpg"
          alt="카드 뒷면"
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover scale-[1.32]"
        />
        <div className="pointer-events-none absolute inset-[2px] rounded-[inherit] border border-[#F5E0A3]/35" />
        <CardSpecularSheen x={38} y={24} />
      </div>
    );
  }

  const suitColor = getSuitColor(card.suit, fourColor);
  const rankLabel = rankToLabel(card.rank);

  return (
    <div
      className={`relative flex flex-col justify-between overflow-hidden bg-[#F3EBD7] border select-none ${sizeCls} ${
        highlighted
          ? 'z-[2] -translate-y-1 border-[#F5D76E] ring-2 ring-[#F5D76E] shadow-[0_0_0_1px_rgba(245,215,110,0.85),0_0_22px_rgba(245,196,66,0.72),0_14px_24px_rgba(0,0,0,0.45)]'
          : 'border-[#CDBF9E] shadow-[0_7px_14px_rgba(0,0,0,0.42),0_1px_0_rgba(90,70,30,0.18)]'
      } ${dimmed ? 'opacity-70 saturate-[0.78] brightness-[0.9]' : ''} ${className}`}
      aria-label={`${rankLabel}${card.suit}`}
      data-card-face="matte"
      data-winning-card={highlighted ? 'true' : 'false'}
    >
      <div
        className={`flex flex-col items-center self-start ${
          size === 'hand' || size === 'reveal' ? 'pl-1 pt-0.5 sm:pl-1.5 sm:pt-1' : 'pl-1.5 pt-1'
        }`}
        style={{ color: suitColor }}
      >
        <span className={`font-black tracking-tight tabular-nums ${RANK_TEXT_SIZE[size]}`}>
          {rankLabel}
        </span>
        <SuitIcon suit={card.suit} className={`mt-0.5 ${CORNER_PIP_SIZE[size]}`} />
      </div>

      <div className="flex items-center justify-center pb-1.5" style={{ color: suitColor }}>
        <SuitIcon suit={card.suit} className={CENTER_PIP_SIZE[size]} />
      </div>
    </div>
  );
};
