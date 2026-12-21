import React, { useState } from 'react';
import type { HwatuCard } from '../games/hwatuDeck';
import { CardSpecularSheen } from './PhysicalTable';

interface HwatuCardViewProps {
  card?: HwatuCard | null;
  faceDown?: boolean;
  size?: '2xs' | 'xs' | 'sm' | 'md' | 'lg';
  selected?: boolean;
  highlighted?: boolean;
  dimmed?: boolean;
  clickable?: boolean;
  onClick?: () => void;
  onMouseEnter?: () => void;
  onMouseLeave?: () => void;
  className?: string;
}

const SIZE_CLS: Record<NonNullable<HwatuCardViewProps['size']>, string> = {
  '2xs': 'w-8 h-[50px] sm:w-9 sm:h-[56px] short:w-7 short:h-[44px] rounded-[4px]',
  xs: 'w-9 h-[56px] sm:w-10 sm:h-[62px] short:w-7 short:h-[44px] rounded-[4px]',
  sm: 'w-12 h-[74px] sm:w-[54px] sm:h-[84px] short:w-9 short:h-[56px] rounded-[5px]',
  md: 'w-[60px] h-[94px] sm:w-[66px] sm:h-[102px] short:w-[46px] short:h-[72px] rounded-[7px]',
  lg: 'w-[68px] h-[106px] sm:w-[76px] sm:h-[118px] short:w-14 short:h-[88px] rounded-[8px]',
};

function kindTag(card: HwatuCard): { label: string; bg: string; fg: string } {
  if (card.kind === 'gwang') return { label: card.isBikwang ? '비광' : '光', bg: '#B91C1C', fg: '#FEF08A' };
  if (card.kind === 'animal') {
    if (card.canBeSsangpi) return { label: '열·쌍', bg: '#7C2D12', fg: '#FDE68A' };
    return { label: card.isGodori ? '고도리' : '열', bg: '#047857', fg: '#ECFDF5' };
  }
  if (card.kind === 'ribbon') {
    if (card.ribbonType === 'hong') return { label: '홍단', bg: '#DC2626', fg: '#FFFFFF' };
    if (card.ribbonType === 'cheong') return { label: '청단', bg: '#1D4ED8', fg: '#FFFFFF' };
    if (card.ribbonType === 'cho') return { label: '초단', bg: '#9F1239', fg: '#FFFFFF' };
    return { label: '비띠', bg: '#475569', fg: '#FFFFFF' };
  }
  if (card.kind === 'ssangpi') return { label: '쌍피', bg: '#92400E', fg: '#FEF3C7' };
  return { label: '피', bg: '#334155', fg: '#E2E8F0' };
}

export const HwatuCardView: React.FC<HwatuCardViewProps> = ({
  card,
  faceDown = false,
  size = 'md',
  selected = false,
  highlighted = false,
  dimmed = false,
  clickable = false,
  onClick,
  onMouseEnter,
  onMouseLeave,
  className = '',
}) => {
  const sizeCls = SIZE_CLS[size];
  const [sheen, setSheen] = useState({ x: 36, y: 22 });
  const trackSheen = (e: React.PointerEvent<HTMLElement>) => {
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
        className={`relative overflow-hidden border border-[#F59E0B]/45 bg-[#7F1D1D] shadow-[0_8px_16px_rgba(0,0,0,0.58),0_2px_0_rgba(0,0,0,0.32)] select-none ${sizeCls} ${
          dimmed ? 'opacity-45' : ''
        } ${className}`}
        aria-label="화투 뒷면"
      >
        <img
          src="/src/assets/images/hwatu_back_crimson_1796958821460.jpg"
          alt="화투 뒷면"
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover scale-[1.58]"
        />
        <div className="pointer-events-none absolute inset-[2px] rounded-[inherit] border border-[#FDE047]/35" />
        <CardSpecularSheen x={sheen.x} y={sheen.y} />
      </div>
    );
  }

  const tag = kindTag(card);
  const interactiveCls = clickable
    ? 'cursor-pointer hover:-translate-y-2 short:hover:-translate-y-1 hover:shadow-[0_12px_22px_rgba(0,0,0,0.65)] active:scale-95'
    : '';
  const stateCls = selected
    ? 'ring-2 ring-[#FACC15] -translate-y-2 short:-translate-y-1 border-[#FACC15] shadow-[0_10px_24px_rgba(250,204,21,0.5)]'
    : highlighted
      ? 'ring-2 ring-[#34D399] -translate-y-1 border-[#34D399] shadow-[0_8px_20px_rgba(52,211,153,0.45)]'
      : 'border-[#B91C1C] shadow-[0_6px_14px_rgba(0,0,0,0.5)]';

  const TagEl = clickable ? 'button' : 'div';
  const showTag = size !== 'xs' && size !== '2xs';

  return (
    <TagEl
      {...(clickable ? { type: 'button' as const, onClick } : {})}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      onPointerMove={trackSheen}
      aria-label={`${card.month}월 ${card.titleKo}`}
      className={`relative overflow-hidden border bg-white select-none transition-transform duration-150 ${sizeCls} ${stateCls} ${interactiveCls} ${
        dimmed ? 'opacity-45 saturate-75' : ''
      } ${className}`}
    >
      <CardSpecularSheen x={sheen.x} y={sheen.y} />
      <img
        src={`/src/assets/hwatu/${card.id}.jpg`}
        alt={`${card.month}월 ${card.titleKo}`}
        referrerPolicy="no-referrer"
        draggable={false}
        className="h-full w-full object-fill"
      />

      {/* Top-left crisp month badge */}
      <span
        className={`pointer-events-none absolute left-0.5 top-0.5 rounded bg-black/78 px-1 py-[1px] font-mono-num font-bold leading-none text-white shadow ${
          size === '2xs' ? 'text-[8px]' : 'text-[9px] sm:text-[10px] short:text-[8px]'
        }`}
      >
        {card.month}
      </span>

      {/* Bottom-right compact Hwatu type badge */}
      {showTag && (
        <span
          className="pointer-events-none absolute bottom-0.5 right-0.5 rounded px-1 py-[1px] text-[8px] sm:text-[9px] short:text-[7.5px] font-extrabold leading-none shadow"
          style={{ backgroundColor: tag.bg, color: tag.fg }}
        >
          {tag.label}
        </span>
      )}
    </TagEl>
  );
};
