import React from 'react';
import { useFxLevel } from '../utils/fxSettings';

export interface FlightItem {
  id: string;
  kind: 'card' | 'hwatu' | 'chip';
  fromX: number; // % of stage width (0..100)
  fromY: number; // % of stage height (0..100)
  toX: number;
  toY: number;
  delayMs?: number;
  durationMs?: number;
  rot0?: number;
  rot1?: number;
  color?: string;
}

interface TableMotionLayerProps {
  flights: FlightItem[];
  zIndexClass?: string;
}

/**
 * Pure GPU transform/opacity flight layer for dealing cards/hwatu and tossing/sweeping chips.
 * Zero layout thrashing and always pointer-events-none.
 */
export const TableMotionLayer: React.FC<TableMotionLayerProps> = ({
  flights,
  zIndexClass = 'z-25',
}) => {
  const { fxLevel } = useFxLevel();
  if (fxLevel === 'off' || flights.length === 0) return null;

  return (
    <div
      aria-hidden="true"
      data-motion-layer="true"
      className={`pointer-events-none absolute inset-0 ${zIndexClass} overflow-hidden`}
      style={{ containerType: 'size' }}
    >
      {flights.map((item) => {
        const dxPct = item.toX - item.fromX;
        const dyPct = item.toY - item.fromY;
        const duration = fxLevel === 'high' ? (item.durationMs ?? 320) : Math.round((item.durationMs ?? 280) * 0.82);

        return (
          <div
            key={item.id}
            className={`${fxLevel === 'high' ? 'animate-fx-flight-arc' : 'animate-fx-flight'} absolute`}
            style={{
              left: `${item.fromX}%`,
              top: `${item.fromY}%`,
              marginLeft: item.kind === 'chip' ? -10 : -18,
              marginTop: item.kind === 'chip' ? -10 : -26,
              '--fx-dx': `${dxPct}cqw`,
              '--fx-dy': `${dyPct}cqh`,
              '--fx-rot0': `${item.rot0 ?? -12}deg`,
              '--fx-rot1': `${item.rot1 ?? 8}deg`,
              '--fx-dur': `${duration}ms`,
              '--fx-delay': `${item.delayMs ?? 0}ms`,
            } as React.CSSProperties}
          >
            {item.kind === 'chip' ? (
              <div className="relative h-6 w-6 drop-shadow-[0_4px_8px_rgba(0,0,0,0.75)]">
                <svg viewBox="0 0 24 24" className="absolute left-0 top-1.5 h-5 w-5 opacity-80">
                  <circle cx="12" cy="12" r="10" fill={item.color ?? '#D4AF37'} stroke="#FFF8DC" strokeWidth="2.2" strokeDasharray="4 3" />
                </svg>
                <svg viewBox="0 0 24 24" className="absolute left-0 top-0.5 h-5 w-5">
                  <circle cx="12" cy="12" r="10" fill={item.color ?? '#D4AF37'} stroke="#FFF8DC" strokeWidth="2.4" strokeDasharray="4 3" />
                  <circle cx="12" cy="12" r="5.5" fill="none" stroke="#FFF8DC" strokeWidth="1.2" opacity="0.9" />
                </svg>
              </div>
            ) : item.kind === 'hwatu' ? (
              <div className="h-12 w-8 rounded-[4px] border border-[#FDE047]/65 bg-gradient-to-br from-[#B91C1C] via-[#7F1D1D] to-[#450A0A] shadow-[0_8px_18px_rgba(0,0,0,0.65)]" />
            ) : (
              <div className="h-12 w-8 rounded-[5px] border border-[#F5E0A3]/65 bg-gradient-to-br from-[#7F1D2C] via-[#4C0D19] to-[#26060D] shadow-[0_8px_18px_rgba(0,0,0,0.65)]" />
            )}
          </div>
        );
      })}
    </div>
  );
};

/**
 * Helper seat anchor coordinates (%) matching the visual oval order for Hold'em / Seotda / Seven Poker.
 */
export function getOvalSeatAnchor(visualIdx: number, maxSeats: number): { x: number; y: number } {
  if (maxSeats <= 5) {
    const map = [
      { x: 50, y: 86 },
      { x: 14, y: 60 },
      { x: 24, y: 18 },
      { x: 76, y: 18 },
      { x: 86, y: 60 },
    ];
    return map[visualIdx % map.length];
  }
  if (maxSeats === 6) {
    const map = [
      { x: 50, y: 86 },
      { x: 12, y: 62 },
      { x: 14, y: 26 },
      { x: 50, y: 14 },
      { x: 86, y: 26 },
      { x: 88, y: 62 },
    ];
    return map[visualIdx % map.length];
  }
  const map9 = [
    { x: 50, y: 86 },
    { x: 18, y: 78 },
    { x: 10, y: 50 },
    { x: 16, y: 22 },
    { x: 35, y: 13 },
    { x: 65, y: 13 },
    { x: 84, y: 22 },
    { x: 90, y: 50 },
    { x: 82, y: 78 },
  ];
  return map9[visualIdx % map9.length];
}
