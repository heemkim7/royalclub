import React, { useEffect, useState } from 'react';
import { Bot, Plus, UserMinus } from 'lucide-react';
import type { Card, PublicSeatView, SeatReaction } from '../poker/types';
import {
  actionBadgeLabel,
  actionBadgeTone,
  formatShowdownHandRankKo,
  shouldDimShowdownHoleCard,
  turnTimerStroke,
  turnTimerTone,
} from '../utils/holdemTablePolish';
import { ChipStack } from './ChipStack';
import { SeatChipTower } from './PhysicalTable';
import { PlayingCard } from './PlayingCard';
import { FlipCard3D, SqueezePlayingCard } from './TactileEffects';

interface PlayerSeatProps {
  seatIndex: number;
  seat: PublicSeatView | null;
  isHero: boolean;
  isHost: boolean;
  canSitHere: boolean;
  fourColor: boolean;
  handNumber?: number;
  street?: string;
  wonByFold?: boolean;
  turnProgress: number; // 0..1 remaining
  winAmount: number;
  winningCardKeys: Set<string>;
  reaction?: SeatReaction;
  betOffsetClass: string;
  onSitDown: (seatIndex: number) => void;
  onAddBot: (seatIndex: number) => void;
  onRemoveBot: (seatIndex: number) => void;
  onRevealStateChange?: (allRevealed: boolean) => void;
  tellNode?: React.ReactNode;
  chipTrickNode?: React.ReactNode;
  cardPlacement?: 'above' | 'below' | 'beside' | 'left' | 'right' | 'rail-left' | 'rail-right' | 'showdown-bl' | 'showdown-br' | 'showdown-top';
}

function cardKey(c: Card): string {
  return `${c.rank}-${c.suit}`;
}

const TurnTimerRing: React.FC<{ progress: number; active: boolean }> = ({ progress, active }) => {
  if (!active) return null;
  const tone = turnTimerTone(progress);
  const stroke = turnTimerStroke(tone);
  const radius = 22;
  const circ = 2 * Math.PI * radius;
  const clamped = Math.max(0.02, Math.min(1, progress));
  return (
    <svg
      viewBox="0 0 52 52"
      className="pointer-events-none absolute inset-[-6px] h-[calc(100%+12px)] w-[calc(100%+12px)]"
      aria-hidden="true"
      data-turn-timer-ring={tone}
    >
      <circle cx="26" cy="26" r={radius} fill="none" stroke="rgba(0,0,0,0.45)" strokeWidth="3.4" />
      <circle
        cx="26"
        cy="26"
        r={radius}
        fill="none"
        stroke={stroke}
        strokeWidth="3.4"
        strokeLinecap="round"
        strokeDasharray={circ}
        strokeDashoffset={circ * (1 - clamped)}
        transform="rotate(-90 26 26)"
      />
    </svg>
  );
};

export const PlayerSeat: React.FC<PlayerSeatProps> = ({
  seatIndex,
  seat,
  isHero,
  isHost,
  canSitHere,
  fourColor,
  handNumber = 0,
  street = '',
  wonByFold = false,
  turnProgress,
  winAmount,
  winningCardKeys,
  reaction,
  betOffsetClass,
  onSitDown,
  onAddBot,
  onRemoveBot,
  onRevealStateChange,
  tellNode,
  chipTrickNode,
  cardPlacement = 'above',
}) => {
  const [revealedMap, setRevealedMap] = useState<Record<number, boolean>>({});

  useEffect(() => {
    setRevealedMap({});
  }, [handNumber]);

  const isFoldedForReveal = Boolean(seat?.folded);
  const holeCount = seat?.holeCards?.length ?? 0;
  const allHeroCardsRevealed =
    !isHero ||
    street === 'SHOWDOWN' ||
    street === 'WAITING' ||
    isFoldedForReveal ||
    holeCount === 0 ||
    Array.from({ length: holeCount }).every((_, i) => Boolean(revealedMap[i]));

  useEffect(() => {
    if (isHero && onRevealStateChange) {
      onRevealStateChange(allHeroCardsRevealed);
    }
  }, [isHero, allHeroCardsRevealed, onRevealStateChange]);

  const setCardRevealed = (idx: number, nextRevealed: boolean) => {
    setRevealedMap((prev) => ({ ...prev, [idx]: nextRevealed }));
  };

  if (!seat) {
    if (!canSitHere && !isHost) {
      return (
        <div className="flex h-12 w-24 items-center justify-center rounded-lg border border-dashed border-white/15 bg-black/30 text-[11px] text-[#7D8C84]">
          빈 좌석
        </div>
      );
    }

    return (
      <div className="flex flex-col items-center gap-1">
        {canSitHere ? (
          <button
            type="button"
            onClick={() => onSitDown(seatIndex)}
            className="flex h-12 w-24 items-center justify-center gap-1 rounded-lg border border-dashed border-[#D4AF37]/45 bg-[#0A1812]/85 text-xs font-semibold text-[#E6C973] hover:bg-[#13291F] transition-colors"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>착석</span>
          </button>
        ) : (
          isHost && (
            <button
              type="button"
              onClick={() => onAddBot(seatIndex)}
              aria-label={`${seatIndex + 1}번 좌석에 AI 추가`}
              className="flex h-12 w-24 items-center justify-center gap-1 rounded-lg border border-dashed border-[#D4AF37]/30 bg-black/55 text-xs font-semibold text-[#D6E0DA] hover:border-[#D4AF37] hover:bg-[#11241B] hover:text-[#F5E0A3] transition-colors"
            >
              <Bot className="h-3.5 w-3.5 text-[#D4AF37]" aria-hidden="true" />
              <span>+ AI 추가</span>
            </button>
          )
        )}
      </div>
    );
  }

  const actionText = actionBadgeLabel(seat.lastAction, seat.lastActionAmount);
  const actionTone = actionBadgeTone(seat.lastAction);
  const showWinnerHighlight = seat.isWinner;
  const isFolded = seat.folded;
  const showdownReveal = street === 'SHOWDOWN' && Boolean(seat.holeCards) && !isFolded;
  const opponentCardSize = showdownReveal ? 'reveal' : isHero ? 'md' : 'xs';
  const initial = (seat.name.trim()[0] || '?').toUpperCase();

  return (
    <div
      className={`relative flex select-none items-center ${
        cardPlacement === 'below'
          ? 'flex-col-reverse gap-2.5 sm:gap-3'
          : cardPlacement === 'showdown-bl'
            ? 'flex-col-reverse items-start gap-4 sm:gap-3'
          : cardPlacement === 'showdown-br'
            ? 'flex-col-reverse items-end gap-4 sm:gap-3'
          : cardPlacement === 'beside'
            ? 'max-sm:flex-col-reverse max-sm:gap-2 sm:flex-row sm:items-center sm:gap-4'
          : cardPlacement === 'showdown-top'
            ? 'max-sm:flex-col-reverse max-sm:gap-3 sm:flex-row-reverse sm:items-center sm:gap-4'
          : cardPlacement === 'left'
            ? 'max-sm:flex-col max-sm:items-end max-sm:gap-1 sm:flex-row sm:items-center sm:gap-1.5'
            : cardPlacement === 'right'
              ? 'max-sm:flex-col max-sm:items-start max-sm:gap-1 sm:flex-row-reverse sm:items-center sm:gap-1.5'
            : cardPlacement === 'rail-left'
              ? 'max-sm:flex-col max-sm:items-start max-sm:gap-1 sm:flex-row sm:items-center sm:gap-2'
            : cardPlacement === 'rail-right'
              ? 'max-sm:flex-col max-sm:items-end max-sm:gap-1 sm:flex-row-reverse sm:items-center sm:gap-2'
              : 'flex-col'
      }`}
      data-player-seat={seat.playerId}
    >
      {tellNode}

      {reaction && (
        <div
          key={reaction.id}
          className="animate-reaction-bubble pointer-events-none absolute -top-10 z-30 whitespace-nowrap rounded-lg border border-[#D4AF37]/45 bg-[#12261E] px-2.5 py-1 text-xs font-semibold text-[#FFF4D2] shadow-lg"
        >
          {reaction.text}
        </div>
      )}

      {winAmount > 0 && street === 'SHOWDOWN' && (
        <div
          key={`win-${winAmount}`}
          data-winner-crown="true"
          className={`animate-winner-crown pointer-events-none absolute z-30 flex items-center gap-1 whitespace-nowrap rounded-full border border-[#F5D76E]/80 bg-[#1A1406]/95 px-2 py-0.5 font-mono-num text-[11px] font-black text-[#FFF4C8] shadow-[0_0_16px_rgba(245,196,66,0.45)] ${
            isHero
              ? 'left-[calc(100%+6px)] top-[46%]'
              : cardPlacement === 'showdown-bl'
                ? 'left-[calc(100%+4px)] top-0'
                : cardPlacement === 'showdown-br'
                  ? 'right-[calc(100%+4px)] top-0'
                  : cardPlacement === 'below' || cardPlacement === 'showdown-top'
                    ? '-top-7 left-1/2 -translate-x-1/2'
                    : 'left-1/2 top-[calc(100%+3px)] -translate-x-1/2'
          }`}
        >
          <span aria-hidden="true">🏆</span>
          <span>+₩{winAmount.toLocaleString()}</span>
        </div>
      )}

      {seat.betThisRound > 0 && (
        <div className={`pointer-events-none absolute z-20 ${betOffsetClass}`}>
          <ChipStack amount={seat.betThisRound} compact={!isHero} animateToss />
        </div>
      )}

      {seat.cardCount > 0 && (
        <div
          className={`relative z-[2] flex items-center justify-center ${
            isHero
              ? 'gap-1.5 mb-2'
              : showdownReveal
                ? 'relative z-[4] gap-1'
                : cardPlacement === 'above'
                  ? '-space-x-1.5 mb-1.5'
                  : '-space-x-1.5'
          }`}
          data-hole-cards={isHero ? 'hero' : showdownReveal ? 'opponent-reveal' : 'opponent'}
        >
          {isHero && !allHeroCardsRevealed && street !== 'SHOWDOWN' && street !== 'WAITING' && (
            <span
              data-squeeze-hint="true"
              aria-hidden="true"
              className="pointer-events-none absolute left-1/2 top-1/2 z-20 -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded border border-[#F5E0A3]/75 bg-black/80 px-1.5 py-[1px] text-[9px] font-extrabold text-[#FFF3CC] shadow-md"
            >
              ↑ 쪼기 · 탭
            </span>
          )}
          {seat.holeCards ? (
            seat.holeCards.map((card, i) => {
              const key = cardKey(card);
              const isWinCard = winningCardKeys.size > 0 && winningCardKeys.has(key);
              const dimmed = shouldDimShowdownHoleCard({
                street,
                wonByFold,
                winningCardKeys,
                cardKey: key,
                folded: isFolded,
              });
              const canSqueeze = isHero && !isFolded && street !== 'SHOWDOWN' && street !== 'WAITING';
              const isCardRevealed =
                street === 'SHOWDOWN' || isFolded || Boolean(revealedMap[i]);

              if (canSqueeze) {
                return (
                  <div
                    key={`${card.rank}-${card.suit}-${i}`}
                    className="animate-card-deal"
                    style={{ animationDelay: `${i * 70}ms` }}
                  >
                    <SqueezePlayingCard
                      card={card}
                      size="md"
                      fourColor={fourColor}
                      highlighted={isWinCard}
                      dimmed={false}
                      revealed={isCardRevealed}
                      onRevealChange={(val) => setCardRevealed(i, val)}
                      showHint={false}
                      hintText="↑ 쪼기 · 탭"
                      resetKey={`holdem-${handNumber}-${i}`}
                    />
                  </div>
                );
              }

              return (
                <div
                  key={`${card.rank}-${card.suit}-${i}`}
                  className={isHero ? '' : 'animate-card-deal'}
                  style={isHero ? undefined : { animationDelay: `${i * 60}ms` }}
                >
                  <FlipCard3D
                    card={card}
                    faceDown={false}
                    size={isHero ? 'md' : opponentCardSize}
                    fourColor={fourColor}
                    highlighted={isWinCard}
                    dimmed={dimmed}
                    flipKey={`${isHero ? 'hero' : 'opp'}-${handNumber}-${card.rank}-${card.suit}`}
                    delayMs={isHero ? i * 80 : i * 70}
                  />
                </div>
              );
            })
          ) : (
            Array.from({ length: seat.cardCount }).map((_, i) => (
              <div
                key={i}
                className="animate-card-deal"
                style={{ animationDelay: `${i * 50}ms` }}
              >
                <PlayingCard faceDown size={isHero ? 'md' : 'sm'} dimmed={isFolded} />
              </div>
            ))
          )}
        </div>
      )}

      <div className="relative flex flex-col items-center">
      <div
        data-seat-plate="true"
        className={`relative z-[3] min-w-[100px] sm:min-w-[132px] max-w-[148px] rounded-xl px-1.5 py-1.5 sm:px-2 transition-colors ${
          seat.isTurn
            ? 'bg-[#172C22] border-2 border-[#E6C15A] shadow-[0_0_20px_rgba(230,193,90,0.45)]'
            : showWinnerHighlight
              ? 'bg-[#1B3325] border-2 border-[#10B981] shadow-[0_0_20px_rgba(16,185,129,0.4)]'
              : seat.allIn
                ? 'bg-[#291318] border border-rose-500/70 shadow-[0_0_16px_rgba(244,63,94,0.28)]'
                : isHero
                  ? 'bg-[#101F18]/95 border border-[#D4AF37]/55 shadow-[0_8px_18px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(245,224,163,0.18)]'
                  : 'bg-[#0C1712]/95 border border-[#D4AF37]/28 shadow-[0_8px_16px_rgba(0,0,0,0.38),inset_0_1px_0_rgba(255,255,255,0.06)]'
        } ${isFolded ? 'opacity-50' : ''} ${seat.isWinner && street === 'SHOWDOWN' ? 'winner-seat-glow' : ''}`}
      >
        <div className="flex items-center justify-between gap-1.5">
          <div className="flex items-center gap-1.5 min-w-0">
            <div
              className={`relative flex h-7 w-7 sm:h-8 sm:w-8 shrink-0 items-center justify-center rounded-full border-2 ${
                seat.isTurn
                  ? 'border-[#F5D76E] shadow-[0_0_14px_rgba(245,196,66,0.7)]'
                  : showWinnerHighlight
                    ? 'border-emerald-400 shadow-[0_0_12px_rgba(16,185,129,0.45)]'
                    : 'border-[#D4AF37]/70'
              } bg-gradient-to-b from-[#1B3328] to-[#0B1611] text-[11px] font-black text-[#F5E0A3]`}
              data-avatar-frame="true"
            >
              {initial}
              <TurnTimerRing progress={turnProgress} active={Boolean(seat.isTurn)} />
            </div>
            {seat.isBot && <Bot className="hidden sm:block h-3.5 w-3.5 shrink-0 text-[#8FA89B]" aria-hidden="true" />}
            <span className={`truncate text-[12px] sm:text-sm font-bold max-w-[72px] sm:max-w-[96px] ${isHero ? 'text-[#F5E0A3]' : 'text-[#F5F2EB]'}`}>
              {seat.name}
            </span>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {seat.isDealer && (
              <span
                className="inline-flex h-[18px] w-[18px] items-center justify-center rounded-full border border-[#FFF4D2] bg-gradient-to-b from-[#F8E7A8] to-[#C9A227] text-[10px] font-black text-[#1A1208] shadow"
                title="딜러 버튼"
                data-role-chip="D"
              >
                D
              </span>
            )}
            {seat.isSB && (
              <span
                className="inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full border border-[#93C5FD]/70 bg-[#0B2744] px-1 text-[9px] font-black text-[#DBEAFE]"
                title="스몰 블라인드"
                data-role-chip="SB"
              >
                SB
              </span>
            )}
            {seat.isBB && (
              <span
                className="inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full border border-[#FCD34D]/70 bg-[#3A2A08] px-1 text-[9px] font-black text-[#FDE68A]"
                title="빅 블라인드"
                data-role-chip="BB"
              >
                BB
              </span>
            )}
            {isHost && seat.isBot && (
              <button
                type="button"
                onClick={() => onRemoveBot(seatIndex)}
                aria-label={`${seat.name} 제거`}
                title="AI 제거"
                className="rounded p-0.5 text-[#7D8C84] hover:bg-white/10 hover:text-rose-300"
              >
                <UserMinus className="h-3 w-3" />
              </button>
            )}
          </div>
        </div>

          <div className="mt-0.5 flex items-center justify-between gap-1.5">
          <div className="flex items-center gap-1 min-w-0">
            {chipTrickNode}
            <SeatChipTower chips={seat.chips} baseUnit={100} compact />
            <span className="font-mono-num text-[12px] sm:text-sm font-extrabold text-[#F5F2EB] tabular-nums">
              {seat.chips.toLocaleString()}
            </span>
          </div>
          {!seat.connected && !seat.isBot && (
            <span className="text-[11px] text-rose-400">연결끊김</span>
          )}
        </div>
      </div>

      {actionText && street !== 'SHOWDOWN' && (
        <div
          className={`relative z-20 mt-1 max-w-[150px] truncate rounded-full border px-2 py-0.5 text-[10px] sm:text-[11px] font-extrabold tracking-wide shadow-md ${actionTone.bg} ${actionTone.text} ${actionTone.border}`}
          data-action-badge={seat.lastAction ?? ''}
        >
          {actionText}
        </div>
      )}

      {seat.evaluatedHand && !seat.folded && street === 'SHOWDOWN' && (
        <div
          className={`z-20 rounded-md border border-[#F5D76E] bg-[#1A1406]/95 px-1.5 py-0.5 text-[10px] sm:text-xs font-black text-[#FFF4C8] shadow-[0_0_12px_rgba(245,196,66,0.35)] whitespace-nowrap ${
            isHero
              ? 'pointer-events-none absolute left-[calc(100%+6px)] bottom-1'
              : 'relative mt-1.5'
          }`}
          data-showdown-hand-rank="true"
        >
          {formatShowdownHandRankKo(seat.evaluatedHand.nameKo)}
        </div>
      )}
      </div>
    </div>
  );
};
