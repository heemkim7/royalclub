import React from 'react';
import type { Card } from '../../poker/types';

const RANK: Record<number, string> = {
  2: '2', 3: '3', 4: '4', 5: '5', 6: '6', 7: '7', 8: '8', 9: '9', 10: '10', 11: 'J', 12: 'Q', 13: 'K', 14: 'A',
};
const SUIT: Record<string, string> = { s: '♠', h: '♥', d: '♦', c: '♣' };

interface PlayingCard25Props {
  card?: Card | null;
  faceUp: boolean;
  zIndex?: number;
  dealDelayMs?: number;
  winning?: boolean;
  dimmed?: boolean;
  mucked?: boolean;
  onPeekStart?: () => void;
  onPeekEnd?: () => void;
}

export const PlayingCard25: React.FC<PlayingCard25Props> = ({
  card,
  faceUp,
  zIndex = 1,
  dealDelayMs = 0,
  winning = false,
  dimmed = false,
  mucked = false,
  onPeekStart,
  onPeekEnd,
}) => {
  const red = card?.suit === 'h' || card?.suit === 'd';
  const rank = card ? RANK[card.rank] : '';
  const suit = card ? SUIT[card.suit] : '';
  return (
    <div
      className={`rm25-card ${faceUp && card ? 'is-face' : ''} ${dealDelayMs >= 0 ? 'deal-in' : ''} ${winning ? 'win' : ''} ${dimmed ? 'dim' : ''} ${mucked ? 'rm25-muck' : ''}`}
      style={{ zIndex, animationDelay: `${Math.max(0, dealDelayMs)}ms` }}
      data-card-face={faceUp && card ? `${rank}${suit}` : 'back'}
      onPointerDown={onPeekStart}
      onPointerUp={onPeekEnd}
      onPointerCancel={onPeekEnd}
      onPointerLeave={onPeekEnd}
    >
      <div className="rm25-card-inner">
        <div className="rm25-back" />
        <div className={`rm25-face ${red ? 'red' : ''}`}>
          <div className="rm25-corner">
            <span>{rank}</span>
            <span>{suit}</span>
          </div>
          <div className="rm25-pip">{suit}</div>
          <div className="rm25-corner bottom">
            <span>{rank}</span>
            <span>{suit}</span>
          </div>
        </div>
      </div>
    </div>
  );
};
