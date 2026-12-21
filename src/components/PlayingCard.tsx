import React, { useState } from 'react';
import { rankToLabel } from '../poker/evaluator';
import type { Card, Suit } from '../poker/types';
import { CardSpecularSheen } from './PhysicalTable';

interface PlayingCardProps {
  card?: Card | null;
  faceDown?: boolean;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'hand';
  fourColor?: boolean;
  highlighted?: boolean;
  dimmed?: boolean;
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<PlayingCardProps['size']>, string> = {
  xs: 'w-9 h-[50px] short:w-7 short:h-10 rounded-[5px]',
  sm: 'w-12 h-[68px] short:w-9 short:h-[50px] rounded-[6px]',
  md: 'w-[60px] h-[84px] sm:w-[68px] sm:h-[96px] short:w-11 short:h-[62px] rounded-[8px]',
  lg: 'w-[60px] h-[84px] sm:w-[72px] sm:h-[100px] short:w-12 short:h-[68px] rounded-[9px]',
  hand: 'w-[42px] h-[60px] sm:w-[68px] sm:h-[96px] short:w-11 short:h-[62px] rounded-[7px] sm:rounded-[8px]',
};

const RANK_TEXT_SIZE: Record<NonNullable<PlayingCardProps['size']>, string> = {
  xs: 'text-[12px] short:text-[10px] leading-none',
  sm: 'text-[15px] short:text-[12px] leading-none',
  md: 'text-[18px] sm:text-[20px] short:text-[14px] leading-none',
  lg: 'text-[19px] sm:text-[22px] short:text-[15px] leading-none',
  hand: 'text-[13px] sm:text-[20px] short:text-[14px] leading-none',
};

const CORNER_PIP_SIZE: Record<NonNullable<PlayingCardProps['size']>, string> = {
  xs: 'w-2.5 h-2.5 short:w-2 short:h-2',
  sm: 'w-3 h-3 short:w-2 short:h-2',
  md: 'w-3.5 h-3.5 sm:w-4 sm:h-4 short:w-2.5 short:h-2.5',
  lg: 'w-3.5 h-3.5 sm:w-4 sm:h-4 short:w-2.5 short:h-2.5',
  hand: 'w-2.5 h-2.5 sm:w-4 sm:h-4 short:w-2.5 short:h-2.5',
};

const CENTER_PIP_SIZE: Record<NonNullable<PlayingCardProps['size']>, string> = {
  xs: 'w-4 h-4 short:w-3 short:h-3',
  sm: 'w-5 h-5 short:w-4 short:h-4',
  md: 'w-7 h-7 sm:w-8 sm:h-8 short:w-5 short:h-5',
  lg: 'w-7 h-7 sm:w-9 sm:h-9 short:w-5 short:h-5',
  hand: 'w-5 h-5 sm:w-8 sm:h-8 short:w-5 short:h-5',
};

function getSuitColorClass(suit: Suit, fourColor: boolean): string {
  if (suit === 'h') return 'text-[#C81E2B]';
  if (suit === 's') return 'text-[#181B20]';
  if (suit === 'd') return fourColor ? 'text-[#1D5ED8]' : 'text-[#C81E2B]';
  return fourColor ? 'text-[#0E7C47]' : 'text-[#181B20]';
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
  const [sheen, setSheen] = useState({ x: 38, y: 24 });
  const trackSheen = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    setSheen({
      x: ((e.clientX - rect.left) / rect.width) * 100,
      y: ((e.clientY - rect.top) / rect.height) * 100,
    });
  };

  if (faceDown || !card) {
    return (
      <div
        onPointerMove={trackSheen}
        className={`relative overflow-hidden border border-[#D4AF37]/50 bg-[#5C0F1B] shadow-[0_8px_16px_rgba(0,0,0,0.55),0_2px_0_rgba(0,0,0,0.35)] select-none ${sizeCls} ${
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
        <CardSpecularSheen x={sheen.x} y={sheen.y} />
      </div>
    );
  }

  const colorClass = getSuitColorClass(card.suit, fourColor);
  const rankLabel = rankToLabel(card.rank);

  return (
    <div
      onPointerMove={trackSheen}
      className={`relative flex flex-col justify-between overflow-hidden bg-gradient-to-b from-[#FFFFFF] to-[#F3EFE6] border select-none transition-transform duration-200 ${sizeCls} ${
        highlighted
          ? 'border-[#E6C15A] ring-2 ring-[#E6C15A] -translate-y-1.5 shadow-[0_12px_26px_rgba(212,175,55,0.42),0_3px_0_rgba(0,0,0,0.28)]'
          : 'border-[#D7D2C6] shadow-[0_8px_18px_rgba(0,0,0,0.5),0_2px_0_rgba(0,0,0,0.28)]'
      } ${dimmed ? 'opacity-45 saturate-75' : ''} ${className}`}
      aria-label={`${rankLabel}${card.suit}`}
    >
      <CardSpecularSheen x={sheen.x} y={sheen.y} />
      {/* Top-left rank & suit */}
      <div
        className={`flex flex-col items-center self-start ${
          size === 'hand' ? 'pl-1 pt-0.5 sm:pl-1.5 sm:pt-1' : 'pl-1.5 pt-1'
        } ${colorClass}`}
      >
        <span className={`font-bold tracking-tighter tabular-nums ${RANK_TEXT_SIZE[size]}`}>
          {rankLabel}
        </span>
        <SuitIcon suit={card.suit} className={`mt-0.5 ${CORNER_PIP_SIZE[size]}`} />
      </div>

      {/* Center suit watermark/emblem */}
      <div className={`flex items-center justify-center pb-1.5 ${colorClass}`}>
        <SuitIcon suit={card.suit} className={CENTER_PIP_SIZE[size]} />
      </div>
    </div>
  );
};
