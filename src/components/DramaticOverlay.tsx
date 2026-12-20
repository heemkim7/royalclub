import React, { useEffect, useMemo } from 'react';
import type { DramaticCutinEvent, DramaticTheme } from '../utils/dramaticTriggers';
import { useFxLevel } from '../utils/fxSettings';
import { pokerSound } from '../utils/sound';

interface DramaticOverlayProps {
  event: DramaticCutinEvent | null;
  onComplete?: () => void;
}

const THEME_PALETTE: Record<
  DramaticTheme,
  {
    flashBg: string;
    rayColor: string;
    rayAccent: string;
    bannerBg: string;
    bannerBorder: string;
    titleColor: string;
    badgeBg: string;
    badgeText: string;
    particleColors: string[];
    shockColor: string;
    boltColor: string;
  }
> = {
  gold: {
    flashBg: 'radial-gradient(circle at center, rgba(254,240,138,0.48), rgba(217,119,6,0.18) 45%, transparent 72%)',
    rayColor: '#FDE047',
    rayAccent: '#F59E0B',
    bannerBg: 'linear-gradient(135deg, #2A1903 0%, #523007 50%, #1F1202 100%)',
    bannerBorder: '#FACC15',
    titleColor: '#FFF7CC',
    badgeBg: '#FACC15',
    badgeText: '#1A1102',
    particleColors: ['#FEF08A', '#FBBF24', '#FFFFFF', '#F59E0B'],
    shockColor: 'rgba(250,204,21,0.85)',
    boltColor: '#FEF08A',
  },
  crimson: {
    flashBg: 'radial-gradient(circle at center, rgba(248,113,113,0.52), rgba(153,27,27,0.28) 48%, transparent 75%)',
    rayColor: '#EF4444',
    rayAccent: '#FB923C',
    bannerBg: 'linear-gradient(135deg, #2B070B 0%, #611119 52%, #1D0508 100%)',
    bannerBorder: '#FB7185',
    titleColor: '#FFE4E6',
    badgeBg: '#EF4444',
    badgeText: '#FFF1F2',
    particleColors: ['#FDA4AF', '#EF4444', '#FDBA74', '#FEF08A'],
    shockColor: 'rgba(244,63,94,0.9)',
    boltColor: '#FCA5A5',
  },
  ink: {
    flashBg: 'radial-gradient(circle at center, rgba(253,230,138,0.34), rgba(12,8,7,0.55) 60%, transparent 82%)',
    rayColor: '#F59E0B',
    rayAccent: '#DC2626',
    bannerBg: 'linear-gradient(125deg, #090807 0%, #1E1410 55%, #0D0908 100%)',
    bannerBorder: '#F5C451',
    titleColor: '#FEF3C7',
    badgeBg: '#B91C1C',
    badgeText: '#FEF08A',
    particleColors: ['#FDE047', '#F59E0B', '#EF4444', '#FFFBEB'],
    shockColor: 'rgba(245,158,11,0.85)',
    boltColor: '#FDE68A',
  },
  electric: {
    flashBg: 'radial-gradient(circle at center, rgba(125,211,252,0.45), rgba(250,204,21,0.16) 50%, transparent 76%)',
    rayColor: '#38BDF8',
    rayAccent: '#FACC15',
    bannerBg: 'linear-gradient(135deg, #061829 0%, #0D3552 48%, #1F1205 100%)',
    bannerBorder: '#7DD3FC',
    titleColor: '#F0F9FF',
    badgeBg: '#38BDF8',
    badgeText: '#031320',
    particleColors: ['#BAE6FD', '#38BDF8', '#FDE047', '#FFFFFF'],
    shockColor: 'rgba(56,189,248,0.85)',
    boltColor: '#E0F2FE',
  },
};

function buildSpeedLinePaths(count: number, innerR: number, outerR: number): Array<{ points: string; thick: boolean }> {
  const rays: Array<{ points: string; thick: boolean }> = [];
  for (let i = 0; i < count; i++) {
    const baseAngle = (i / count) * Math.PI * 2;
    const thick = i % 3 === 0;
    const spread = thick ? 0.055 : 0.025;
    const r0 = innerR + (i % 4) * 14;
    const x1 = 300 + Math.cos(baseAngle) * r0;
    const y1 = 300 + Math.sin(baseAngle) * r0;
    const x2 = 300 + Math.cos(baseAngle - spread) * outerR;
    const y2 = 300 + Math.sin(baseAngle - spread) * outerR;
    const x3 = 300 + Math.cos(baseAngle + spread) * outerR;
    const y3 = 300 + Math.sin(baseAngle + spread) * outerR;
    rays.push({
      points: `${x1.toFixed(1)},${y1.toFixed(1)} ${x2.toFixed(1)},${y2.toFixed(1)} ${x3.toFixed(1)},${y3.toFixed(1)}`,
      thick,
    });
  }
  return rays;
}

/**
 * Pure CSS + SVG comic/anime cut-in overlay.
 * Always pointer-events-none so gameplay buttons and turns are never blocked.
 */
export const DramaticOverlay: React.FC<DramaticOverlayProps> = ({ event, onComplete }) => {
  const { fxLevel } = useFxLevel();

  const raysHigh = useMemo(() => buildSpeedLinePaths(30, 86, 300), []);
  const raysNormal = useMemo(() => buildSpeedLinePaths(16, 108, 295), []);

  const particles = useMemo(() => {
    const total = fxLevel === 'high' ? 18 : 8;
    return Array.from({ length: total }).map((_, i) => ({
      angle: Math.round((i / total) * 360 + (i % 2 === 0 ? 7 : -9)),
      dist: 115 + (i % 5) * 28,
      size: i % 3 === 0 ? 9 : 6,
      delay: (i % 6) * 28,
      isDiamond: i % 2 === 0,
    }));
  }, [fxLevel]);

  useEffect(() => {
    if (!event || fxLevel === 'off') return;
    pokerSound.playCutinImpact(event.theme);
    const timer = window.setTimeout(() => {
      onComplete?.();
    }, event.durationMs);
    return () => window.clearTimeout(timer);
  }, [event, fxLevel, onComplete]);

  if (!event || fxLevel === 'off') return null;

  const palette = THEME_PALETTE[event.theme];
  const isHigh = fxLevel === 'high';
  const rays = isHigh ? raysHigh : raysNormal;

  return (
    <div
      key={event.id}
      aria-hidden="true"
      data-dramatic-overlay="true"
      data-dramatic-theme={event.theme}
      className="pointer-events-none fixed inset-0 z-[70] flex items-center justify-center overflow-hidden select-none"
      style={{ '--cutin-dur': `${event.durationMs}ms` } as React.CSSProperties}
    >
      {/* Screen radial impact flash */}
      <div
        className="animate-cutin-flash absolute inset-0"
        style={{ background: palette.flashBg }}
      />

      {/* Comic radial speed lines (pure SVG, zero external images) */}
      <svg
        viewBox="0 0 600 600"
        className="animate-cutin-rays absolute left-1/2 top-1/2 h-[155vmax] w-[155vmax] max-w-none"
        style={{ opacity: isHigh ? 0.92 : 0.48 }}
      >
        {rays.map((ray, idx) => (
          <polygon
            key={idx}
            points={ray.points}
            fill={idx % 2 === 0 ? palette.rayColor : palette.rayAccent}
            fillOpacity={ray.thick ? (isHigh ? 0.5 : 0.28) : isHigh ? 0.28 : 0.14}
          />
        ))}
      </svg>

      {/* Expanding shockwave rings (especially punchy on BUST / ALL-IN) */}
      <span
        className="animate-cutin-shockwave absolute left-1/2 top-1/2 h-44 w-44 rounded-full border-[5px]"
        style={{ borderColor: palette.shockColor }}
      />
      {isHigh && (
        <span
          className="animate-cutin-shockwave absolute left-1/2 top-1/2 h-28 w-28 rounded-full border-[3px]"
          style={{ borderColor: palette.rayAccent, animationDelay: '90ms' }}
        />
      )}

      {/* Lightning bolts (crimson / electric / high mode) */}
      {isHigh && (event.theme === 'electric' || event.theme === 'crimson' || event.theme === 'gold') && (
        <svg
          viewBox="0 0 360 220"
          className="animate-cutin-lightning absolute inset-0 m-auto h-[55vh] w-[90vw] max-w-[760px]"
          fill="none"
        >
          <path
            d="M28 18 L96 86 L74 96 L154 162 M332 22 L262 88 L286 98 L206 168"
            stroke={palette.boltColor}
            strokeWidth="4.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            opacity="0.9"
          />
          <path
            d="M110 8 L138 66 L124 72 L168 122 M250 10 L224 68 L238 74 L194 126"
            stroke={palette.rayColor}
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            opacity="0.7"
          />
        </svg>
      )}

      {/* Seotda ink brush splash ribbon */}
      {event.theme === 'ink' && (
        <svg
          viewBox="0 0 800 180"
          className="animate-cutin-ink absolute w-[112vw] max-w-[960px] h-auto"
          preserveAspectRatio="none"
        >
          <path
            d="M12 72 Q120 26 280 48 T590 36 Q710 22 790 64 L772 132 Q650 162 460 144 T120 154 Q40 150 16 112 Z"
            fill="#0A0706"
            fillOpacity="0.92"
          />
          <path
            d="M36 62 Q180 34 390 46 T756 54"
            stroke="#F5C451"
            strokeWidth="4"
            strokeLinecap="round"
            fill="none"
            opacity="0.82"
          />
          <path
            d="M52 136 Q260 158 510 140 T748 124"
            stroke="#DC2626"
            strokeWidth="3.5"
            strokeLinecap="round"
            fill="none"
            opacity="0.78"
          />
          {/* Ink splatter droplets */}
          <circle cx="92" cy="24" r="7" fill="#0A0706" />
          <circle cx="114" cy="18" r="3.5" fill="#F5C451" />
          <circle cx="705" cy="152" r="8" fill="#0A0706" />
          <circle cx="678" cy="160" r="4" fill="#DC2626" />
        </svg>
      )}

      {/* Burst particles (gold dust / embers / sparks) */}
      <div className="absolute left-1/2 top-1/2">
        {particles.map((p, idx) => (
          <span
            key={idx}
            className="animate-cutin-particle absolute left-0 top-0"
            style={{
              width: p.size,
              height: p.size,
              marginLeft: -p.size / 2,
              marginTop: -p.size / 2,
              borderRadius: p.isDiamond ? '2px' : '999px',
              backgroundColor: palette.particleColors[idx % palette.particleColors.length],
              boxShadow: `0 0 8px ${palette.rayColor}`,
              '--p-angle': `${p.angle}deg`,
              '--p-dist': `${isHigh ? p.dist : Math.round(p.dist * 0.72)}px`,
              animationDelay: `${p.delay}ms`,
            } as React.CSSProperties}
          />
        ))}
      </div>

      {/* Main Bold Comic Speech / Callout Banner */}
      <div className="animate-cutin-banner relative flex flex-col items-center justify-center px-5 py-3.5 sm:px-9 sm:py-5 max-w-[92vw]">
        {event.theme !== 'ink' && (
          <div
            className="absolute inset-0 rounded-2xl border-[3px] shadow-[0_14px_40px_rgba(0,0,0,0.75)]"
            style={{
              background: palette.bannerBg,
              borderColor: palette.bannerBorder,
              boxShadow: `0 0 0 4px #120B05, 0 18px 42px rgba(0,0,0,0.82), 0 0 36px ${palette.shockColor}`,
            }}
          >
            {/* Comic halftone dot corner strip */}
            <div
              className="absolute inset-0 rounded-[13px] opacity-25"
              style={{
                backgroundImage: `radial-gradient(${palette.rayColor} 1.4px, transparent 1.6px)`,
                backgroundSize: '10px 10px',
              }}
            />
          </div>
        )}

        {event.badge && (
          <span
            className="relative z-10 mb-1 rounded-sm px-2.5 py-0.5 text-[10px] sm:text-xs font-black tracking-[0.18em] uppercase shadow"
            style={{ backgroundColor: palette.badgeBg, color: palette.badgeText }}
          >
            {event.badge}
          </span>
        )}

        <div
          className={`relative z-10 text-center font-black tracking-tight leading-none whitespace-nowrap ${
            event.theme === 'ink'
              ? 'font-display text-4xl sm:text-6xl ink-brush-stroke'
              : 'text-3xl sm:text-5xl comic-text-stroke'
          }`}
          style={{ color: palette.titleColor }}
        >
          {event.title}
        </div>

        {event.subtitle && (
          <div className="relative z-10 mt-1.5 rounded bg-black/60 px-2.5 py-0.5 text-[11px] sm:text-sm font-bold text-[#FFF4D2] whitespace-nowrap max-w-[84vw] truncate">
            {event.subtitle}
          </div>
        )}
      </div>
    </div>
  );
};
