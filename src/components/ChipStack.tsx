import React from 'react';
import { getPotChipTowerSpec } from '../utils/casinoStageLogic';

interface ChipStackProps {
  amount: number;
  compact?: boolean;
  animateToss?: boolean;
  className?: string;
}

interface ChipColorTier {
  body: string;
  edge: string;
  rim: string;
}

function getChipTier(amount: number): ChipColorTier {
  if (amount >= 5000) return { body: '#C89B2B', edge: '#FFF3C4', rim: '#8F6A12' };
  if (amount >= 1000) return { body: '#1F2937', edge: '#F3F4F6', rim: '#0B0F17' };
  if (amount >= 500) return { body: '#6D28D9', edge: '#EDE9FE', rim: '#4C1D95' };
  if (amount >= 100) return { body: '#C81E2B', edge: '#FEE2E2', rim: '#7F1D1D' };
  if (amount >= 50) return { body: '#0284C7', edge: '#E0F2FE', rim: '#075985' };
  return { body: '#059669', edge: '#D1FAE5', rim: '#065F46' };
}

function ChipDisc({ tier, size }: { tier: ChipColorTier; size: number }) {
  return (
    <svg
      viewBox="0 0 28 20"
      style={{ width: size, height: Math.round(size * 0.72) }}
      className="drop-shadow-[0_2px_2px_rgba(0,0,0,0.65)]"
      aria-hidden="true"
    >
      {/* 3D thickness skirt + edge stripes */}
      <ellipse cx="14" cy="13.2" rx="12" ry="6.2" fill={tier.rim} />
      <ellipse cx="14" cy="11.4" rx="12" ry="6.3" fill={tier.body} />
      <ellipse cx="14" cy="11.4" rx="12" ry="6.3" fill="none" stroke={tier.edge} strokeWidth="1.6" strokeDasharray="3.2 2.6" opacity="0.9" />
      {/* Top chip face */}
      <ellipse cx="14" cy="8.6" rx="12" ry="6.5" fill={tier.body} stroke={tier.edge} strokeWidth="2.2" strokeDasharray="4.5 3.2" />
      <ellipse cx="14" cy="8.6" rx="7" ry="3.7" fill="none" stroke={tier.edge} strokeWidth="1" opacity="0.85" />
      <ellipse cx="11.2" cy="7.2" rx="3.2" ry="1.5" fill="#FFFFFF" opacity="0.18" />
    </svg>
  );
}

export const ChipStack: React.FC<ChipStackProps> = ({
  amount,
  compact = false,
  animateToss = true,
  className = '',
}) => {
  if (amount <= 0) return null;

  const tier = getChipTier(amount);
  const stackCount =
    amount >= 5000 ? 6 : amount >= 2000 ? 5 : amount >= 1000 ? 4 : amount >= 300 ? 3 : amount >= 100 ? 2 : 1;
  const chipSize = compact ? 18 : 22;
  const stackHeight = Math.round(chipSize * 0.72) + (stackCount - 1) * 3.5;

  return (
    <div
      key={animateToss ? amount : undefined}
      data-bet-pill="true"
      className={`inline-flex w-fit max-w-none items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#D4AF37]/30 bg-black/75 px-2.5 py-0.5 shadow-[0_4px_10px_rgba(0,0,0,0.5)] ${
        animateToss ? 'animate-chip-toss' : ''
      } ${className}`}
    >
      <div className="relative shrink-0" style={{ width: chipSize, height: stackHeight }}>
        {Array.from({ length: stackCount }).map((_, idx) => (
          <div key={idx} className="absolute left-0" style={{ bottom: idx * 3.5 }}>
            <ChipDisc tier={tier} size={chipSize} />
          </div>
        ))}
      </div>
      <span className="font-mono-num text-[11px] sm:text-xs font-bold tabular-nums text-[#FFF3CC] whitespace-nowrap">
        {amount.toLocaleString()}
      </span>
    </div>
  );
};

export const PotChipPile: React.FC<{
  totalPot: number;
  baseUnit?: number;
  className?: string;
}> = ({ totalPot, baseUnit = 100, className = '' }) => {
  if (totalPot <= 0) return null;

  const spec = getPotChipTowerSpec(totalPot, baseUnit);
  const chipSize = spec.tier === 'massive' ? 21 : spec.tier === 'large' ? 20 : 19;

  return (
    <div
      key={`${spec.tier}-${totalPot}`}
      data-pot-tier={spec.tier}
      data-pot-chips={spec.totalVisualChips}
      className={`animate-chip-jolt inline-flex items-end -space-x-2 max-sm:scale-75 ${className}`}
      aria-hidden="true"
    >
      {spec.columns.map((col, cIdx) => {
        const tier = getChipTier(col.chipValue);
        const stepPx = spec.tier === 'massive' ? 3.2 : 3;
        const h = Math.round(chipSize * 0.72) + (col.count - 1) * stepPx;
        return (
          <div key={cIdx} className="relative" style={{ width: chipSize, height: h }}>
            {Array.from({ length: col.count }).map((_, idx) => (
              <div key={idx} className="absolute left-0" style={{ bottom: idx * stepPx }}>
                <ChipDisc tier={tier} size={chipSize} />
              </div>
            ))}
          </div>
        );
      })}
    </div>
  );
};
