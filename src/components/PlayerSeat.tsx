import React, { useEffect, useState } from 'react';
import { Bot, Plus, UserMinus } from 'lucide-react';
import type { Card, PublicSeatView, SeatReaction } from '../poker/types';
import { useFxLevel } from '../utils/fxSettings';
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
}

function cardKey(c: Card): string {
  return `${c.rank}-${c.suit}`;
}

function actionLabelKo(seat: PublicSeatView): string | null {
  if (!seat.lastAction) return null;
  switch (seat.lastAction) {
    case 'FOLD': return '폴드';
    case 'CHECK': return '체크';
    case 'CALL': return `콜 ${seat.lastActionAmount.toLocaleString()}`;
    case 'BET': return `벳 ${seat.lastActionAmount.toLocaleString()}`;
    case 'RAISE': return `레이즈 ${seat.lastActionAmount.toLocaleString()}`;
    case 'ALL_IN': return '올인!';
  }
}

export const PlayerSeat: React.FC<PlayerSeatProps> = ({
  seatIndex,
  seat,
  isHero,
  isHost,
  canSitHere,
  fourColor,
  handNumber = 0,
  street = '',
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
}) => {
  const { fxLevel } = useFxLevel();
  const [revealedMap, setRevealedMap] = useState<Record<number, boolean>>({});

  // Start Hero hole cards face-down for tactile squeeze when a new hand deals (unless FX is off)
  useEffect(() => {
    setRevealedMap({});
  }, [handNumber]);

  const isFoldedForReveal = Boolean(seat?.folded);
  const holeCount = seat?.holeCards?.length ?? 0;
  const allHeroCardsRevealed =
    !isHero ||
    fxLevel === 'off' ||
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

  const actionText = actionLabelKo(seat);
  const showWinnerHighlight = seat.isWinner;
  const isFolded = seat.folded;

  return (
    <div className="relative flex flex-col items-center select-none">
      {/* Opponent Tell indicator */}
      {tellNode}

      {/* Floating reaction bubble */}
      {reaction && (
        <div
          key={reaction.id}
          className="animate-reaction-bubble pointer-events-none absolute -top-10 z-30 whitespace-nowrap rounded-lg border border-[#D4AF37]/45 bg-[#12261E] px-2.5 py-1 text-xs font-semibold text-[#FFF4D2] shadow-lg"
        >
          {reaction.text}
        </div>
      )}

      {/* Floating Showdown Chip Win Gain */}
      {winAmount > 0 && (
        <div
          key={`win-${winAmount}`}
          className="animate-win-gain pointer-events-none absolute -top-9 z-30 whitespace-nowrap rounded-md border border-emerald-400/60 bg-[#09291B]/95 px-2.5 py-0.5 font-mono-num text-xs font-bold text-[#6EE7B7] shadow-[0_4px_14px_rgba(16,185,129,0.4)]"
        >
          +{winAmount.toLocaleString()}
        </div>
      )}

      {/* Bet chips pushed toward table center */}
      {seat.betThisRound > 0 && (
        <div className={`pointer-events-none absolute z-20 ${betOffsetClass}`}>
          <ChipStack amount={seat.betThisRound} compact={!isHero} animateToss />
        </div>
      )}

      {/* Hole Cards */}
      {seat.cardCount > 0 && (
        <div className={`flex items-center justify-center ${isHero ? 'gap-1.5 mb-1.5' : '-space-x-2 mb-1'}`}>
          {seat.holeCards ? (
            seat.holeCards.map((card, i) => {
              const isWinCard = winningCardKeys.size > 0 && winningCardKeys.has(cardKey(card));
              const canSqueeze = isHero && !isFolded && street !== 'SHOWDOWN' && street !== 'WAITING';
              const isCardRevealed =
                fxLevel === 'off' || street === 'SHOWDOWN' || isFolded || Boolean(revealedMap[i]);

              if (canSqueeze) {
                return (
                  <div
                    key={`${card.rank}-${card.suit}-${i}`}
                    className="animate-card-deal"
                    style={{ animationDelay: `${i * 80}ms` }}
                  >
                    <SqueezePlayingCard
                      card={card}
                      size="md"
                      fourColor={fourColor}
                      highlighted={isWinCard}
                      dimmed={false}
                      revealed={isCardRevealed}
                      onRevealChange={(val) => setCardRevealed(i, val)}
                      showHint={i === (seat.holeCards?.length ?? 1) - 1 && !isCardRevealed}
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
                  style={isHero ? undefined : { animationDelay: `${i * 75}ms` }}
                >
                  <FlipCard3D
                    card={card}
                    faceDown={false}
                    size={isHero ? 'md' : 'sm'}
                    fourColor={fourColor}
                    highlighted={isWinCard}
                    dimmed={isFolded || (winningCardKeys.size > 0 && !isWinCard && !seat.isWinner)}
                    flipKey={`${isHero ? 'hero' : 'opp'}-${handNumber}-${card.rank}-${card.suit}`}
                    delayMs={isHero ? i * 95 : i * 100}
                  />
                </div>
              );
            })
          ) : (
            Array.from({ length: seat.cardCount }).map((_, i) => (
              <div
                key={i}
                className="animate-card-deal"
                style={{ animationDelay: `${i * 60}ms` }}
              >
                <PlayingCard faceDown size={isHero ? 'md' : 'xs'} dimmed={isFolded} />
              </div>
            ))
          )}
        </div>
      )}

      {/* Seat Nameplate */}
      <div
        className={`relative min-w-[128px] sm:min-w-[150px] rounded-lg px-2.5 py-1.5 transition-colors ${
          seat.isTurn
            ? 'bg-[#172C22] border-2 border-[#E6C15A] shadow-[0_0_20px_rgba(230,193,90,0.4)]'
            : showWinnerHighlight
              ? 'bg-[#1B3325] border-2 border-[#10B981] shadow-[0_0_20px_rgba(16,185,129,0.4)]'
              : seat.allIn
                ? 'bg-[#291318] border border-rose-500/70 shadow-[0_0_16px_rgba(244,63,94,0.28)]'
                : isHero
                  ? 'bg-[#101F18]/95 border border-[#D4AF37]/45 shadow-md'
                  : 'bg-[#0C1712]/95 border border-white/15 shadow-md'
        } ${isFolded ? 'opacity-50' : ''}`}
      >
        {/* Top Row: Name + Role/Remove */}
        <div className="flex items-center justify-between gap-1.5">
          <div className="flex items-center gap-1 min-w-0">
            {seat.isBot && <Bot className="h-3.5 w-3.5 shrink-0 text-[#8FA89B]" aria-hidden="true" />}
            <span className={`truncate text-[13px] sm:text-sm font-bold max-w-[96px] sm:max-w-[114px] ${isHero ? 'text-[#F5E0A3]' : 'text-[#F5F2EB]'}`}>
              {seat.name}
            </span>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {seat.isDealer && (
              <span
                className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-[#F5E0A3] text-[10px] font-extrabold text-[#0B1410] shadow"
                title="딜러 버튼"
              >
                D
              </span>
            )}
            {seat.isSB && !seat.isDealer && (
              <span className="text-[10px] font-bold text-[#93C5FD]">SB</span>
            )}
            {seat.isBB && (
              <span className="text-[10px] font-bold text-[#FCD34D]">BB</span>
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

        {/* Bottom Row: Chips + Action Status */}
        <div className="mt-0.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1 min-w-0">
            {chipTrickNode}
            <SeatChipTower chips={seat.chips} baseUnit={100} compact />
            <span className="font-mono-num text-[13px] sm:text-sm font-extrabold text-[#F5F2EB]">
              {seat.chips.toLocaleString()}
            </span>
          </div>
          {actionText && (
            <span
              className={`text-[11px] font-bold whitespace-nowrap ${
                seat.lastAction === 'FOLD'
                  ? 'text-slate-400'
                  : seat.lastAction === 'ALL_IN'
                    ? 'text-rose-400'
                    : seat.lastAction === 'RAISE' || seat.lastAction === 'BET'
                      ? 'text-[#F59E0B]'
                      : 'text-emerald-400'
              }`}
            >
              {actionText}
            </span>
          )}
          {!seat.connected && !seat.isBot && (
            <span className="text-[11px] text-rose-400">연결끊김</span>
          )}
        </div>

        {/* Turn countdown progress bar */}
        {seat.isTurn && (
          <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-black/50">
            <div
              className={`h-full origin-left transition-transform duration-150 ${
                turnProgress < 0.25 ? 'bg-rose-500' : 'bg-[#E6C15A]'
              }`}
              style={{ transform: `scaleX(${Math.max(0.02, turnProgress)})` }}
            />
          </div>
        )}
      </div>

      {/* Evaluated hand label at showdown */}
      {seat.evaluatedHand && !seat.folded && (
        <div className="mt-1 text-[11px] font-semibold text-[#F5E0A3] bg-black/80 px-2 py-0.5 rounded border border-[#D4AF37]/35 whitespace-nowrap">
          {seat.evaluatedHand.nameKo}
        </div>
      )}
    </div>
  );
};
