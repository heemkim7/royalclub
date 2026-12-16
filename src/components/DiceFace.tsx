import React from 'react';

interface DiceFaceProps {
  value: number;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  locked?: boolean;
  wildStar?: boolean;
  clickable?: boolean;
  highlighted?: boolean;
  dimmed?: boolean;
  onClick?: () => void;
  className?: string;
}

const SIZE_MAP: Record<NonNullable<DiceFaceProps['size']>, string> = {
  xs: 'h-6 w-6 rounded-[5px]',
  sm: 'h-8 w-8 rounded-[6px]',
  md: 'h-11 w-11 sm:h-12 sm:w-12 short:h-9 short:w-9 rounded-[9px]',
  lg: 'h-13 w-13 sm:h-16 sm:w-16 short:h-11 short:w-11 rounded-[12px]',
};

const PIP_POSITIONS: Record<number, [number, number][]> = {
  1: [[50, 50]],
  2: [
    [28, 28],
    [72, 72],
  ],
  3: [
    [28, 28],
    [50, 50],
    [72, 72],
  ],
  4: [
    [28, 28],
    [72, 28],
    [28, 72],
    [72, 72],
  ],
  5: [
    [28, 28],
    [72, 28],
    [50, 50],
    [28, 72],
    [72, 72],
  ],
  6: [
    [28, 24],
    [72, 24],
    [28, 50],
    [72, 50],
    [28, 76],
    [72, 76],
  ],
};

export const DiceFace: React.FC<DiceFaceProps> = ({
  value,
  size = 'md',
  locked = false,
  wildStar = false,
  clickable = false,
  highlighted = false,
  dimmed = false,
  onClick,
  className = '',
}) => {
  const safeVal = value >= 1 && value <= 6 ? value : 1;
  const pips = PIP_POSITIONS[safeVal] ?? PIP_POSITIONS[1];
  const isOne = safeVal === 1;
  const radius = safeVal === 1 ? (wildStar ? 13 : 12.5) : 9;

  const baseBody = (
    <div
      className={`relative flex items-center justify-center bg-gradient-to-b from-[#FFFDF7] to-[#EAE3D2] border select-none transition-all duration-150 ${SIZE_MAP[size]} ${
        locked
          ? 'border-[#D4AF37] ring-2 ring-[#D4AF37] -translate-y-1 shadow-[0_10px_22px_rgba(212,175,55,0.45)]'
          : highlighted
            ? 'border-emerald-400 ring-2 ring-emerald-400/80 shadow-[0_6px_18px_rgba(16,185,129,0.35)]'
            : 'border-[#CFC6B4] shadow-[0_5px_12px_rgba(0,0,0,0.48)]'
      } ${dimmed ? 'opacity-45' : ''} ${clickable ? 'cursor-pointer hover:scale-105 active:scale-95' : ''} ${className}`}
      aria-label={`주사위 ${safeVal}${locked ? ' (고정됨)' : ''}`}
    >
      <svg viewBox="0 0 100 100" className="h-full w-full" aria-hidden="true">
        {isOne && wildStar ? (
          <path
            d="M50 16 L59.5 37.5 L83 40 L65.5 56 L70 79 L50 67.5 L30 79 L34.5 56 L17 40 L40.5 37.5 Z"
            fill="#C81E2B"
            stroke="#7F1D1D"
            strokeWidth="2.5"
          />
        ) : (
          pips.map(([cx, cy], idx) => (
            <circle
              key={idx}
              cx={cx}
              cy={cy}
              r={radius}
              fill={isOne ? '#C81E2B' : safeVal === 4 ? '#9F1239' : '#181B20'}
            />
          ))
        )}
      </svg>

      {locked && (
        <span className="pointer-events-none absolute -top-2 left-1/2 -translate-x-1/2 rounded bg-[#D4AF37] px-1.5 py-[1px] text-[9px] font-extrabold tracking-wider text-[#09120E] shadow whitespace-nowrap">
          HOLD
        </span>
      )}
    </div>
  );

  if (clickable && onClick) {
    return (
      <button type="button" onClick={onClick} className="focus:outline-none">
        {baseBody}
      </button>
    );
  }

  return baseBody;
};
