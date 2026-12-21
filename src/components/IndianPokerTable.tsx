import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, HelpCircle, Play, Users } from 'lucide-react';
import type { IndianPokerPublicSeat, IndianPokerSnapshot } from '../games/snapshotTypes';
import type { ActionKind } from '../poker/types';
import { BetAmountInput } from './BetAmountInput';
import { ImpactBurst } from './TactileEffects';

interface IndianPokerTableProps {
  snapshot: IndianPokerSnapshot;
  onAction: (action: ActionKind, amount?: number) => void;
  onStartGame: () => void;
  onNextHand: () => void;
  onAddBot: () => void;
  onSitDown: (seatIndex: number) => void;
  soundMuted: boolean;
}

const ForeheadCard: React.FC<{
  card: IndianPokerPublicSeat['card'];
  hiddenSelf?: boolean;
  folded?: boolean;
  size?: 'sm' | 'lg';
  winner?: boolean;
}> = ({ card, hiddenSelf, folded, size = 'sm', winner }) => {
  const dims =
    size === 'lg'
      ? 'w-20 h-28 sm:w-24 sm:h-32 text-4xl sm:text-5xl'
      : 'w-14 h-20 sm:w-16 sm:h-24 text-2xl sm:text-3xl';

  if (folded) {
    return (
      <div
        className={`${dims} rounded-xl border border-slate-600/60 bg-slate-900/70 text-slate-500 flex items-center justify-center font-black opacity-50`}
      >
        FOLD
      </div>
    );
  }

  if (hiddenSelf || !card) {
    return (
      <div
        className={`${dims} rounded-xl border-2 border-amber-300/70 bg-gradient-to-br from-rose-900 via-slate-900 to-indigo-950 shadow-xl flex flex-col items-center justify-center text-amber-300 relative overflow-hidden`}
      >
        <HelpCircle className="w-8 h-8 sm:w-10 sm:h-10 opacity-90" />
        <span className="text-[10px] font-bold tracking-wider uppercase text-amber-200/80 mt-0.5">
          비공개
        </span>
      </div>
    );
  }

  const isRed = card.suit === 'red';
  return (
    <div
      className={`${dims} rounded-xl bg-gradient-to-b from-white to-stone-100 border-2 ${
        winner ? 'border-amber-400 ring-4 ring-amber-300/40 scale-105' : 'border-stone-300'
      } shadow-2xl flex flex-col items-center justify-center relative transition-transform`}
    >
      <span
        className={`absolute top-1 left-1.5 text-[10px] font-black ${
          isRed ? 'text-rose-600' : 'text-slate-900'
        }`}
      >
        {isRed ? '♦' : '♠'}
      </span>
      <span className={`font-black leading-none ${isRed ? 'text-rose-600' : 'text-slate-900'}`}>
        {card.rank}
      </span>
      <span
        className={`absolute bottom-1 right-1.5 text-[10px] font-black ${
          isRed ? 'text-rose-600' : 'text-slate-900'
        }`}
      >
        {card.rank === 1 ? 'A' : isRed ? '♦' : '♠'}
      </span>
    </div>
  );
};

export const IndianPokerTable: React.FC<IndianPokerTableProps> = ({
  snapshot,
  onAction,
  onStartGame,
  onNextHand,
  onAddBot,
  onSitDown,
}) => {
  const [raiseAmount, setRaiseAmount] = useState(0);
  const [remainingSec, setRemainingSec] = useState(0);
  const [burst, setBurst] = useState<{ key: number; label: string; tone: 'gold' | 'crimson' }>({
    key: 0,
    label: '',
    tone: 'gold',
  });
  const lastSoundSeqRef = useRef(0);

  const va = snapshot.validActions;
  const isMyTurn = snapshot.phase === 'BETTING' && snapshot.youSeatIndex >= 0 && snapshot.currentTurnIndex === snapshot.youSeatIndex;
  const mySeat = snapshot.youSeatIndex >= 0 ? snapshot.seats[snapshot.youSeatIndex] : null;
  const opponents = useMemo(
    () =>
      snapshot.seats.filter(
        (s): s is IndianPokerPublicSeat => Boolean(s && s.seatIndex !== snapshot.youSeatIndex)
      ),
    [snapshot.seats, snapshot.youSeatIndex]
  );

  const minRaiseTarget = va.canBet ? va.minBet : va.minRaiseTo;

  useEffect(() => {
    if (isMyTurn && (va.canBet || va.canRaise)) {
      setRaiseAmount(minRaiseTarget);
    }
  }, [isMyTurn, va.canBet, va.canRaise, minRaiseTarget]);

  useEffect(() => {
    const tick = () => {
      if (!snapshot.turnDeadline) {
        setRemainingSec(0);
        return;
      }
      const skew = snapshot.serverNow - Date.now();
      setRemainingSec(Math.max(0, Math.ceil((snapshot.turnDeadline - (Date.now() + skew)) / 1000)));
    };
    tick();
    const id = window.setInterval(tick, 250);
    return () => window.clearInterval(id);
  }, [snapshot.turnDeadline, snapshot.serverNow]);

  useEffect(() => {
    const ev = snapshot.lastSoundEvent;
    if (!ev || ev.seq <= lastSoundSeqRef.current) return;
    lastSoundSeqRef.current = ev.seq;
    if (ev.kind === 'penalty') {
      setBurst({ key: ev.seq, label: '10 페널티!', tone: 'crimson' });
    } else if (ev.kind === 'win') {
      setBurst({ key: ev.seq, label: '승리!', tone: 'gold' });
    }
  }, [snapshot.lastSoundEvent]);

  const winnerSet = useMemo(() => new Set(snapshot.winnerIds), [snapshot.winnerIds]);

  return (
    <div className="relative flex flex-col w-full h-full min-h-0 max-w-5xl mx-auto px-2 sm:px-4 py-2 gap-2.5 text-stone-100 select-none">
      {burst.key > 0 && <ImpactBurst burstKey={burst.key} label={burst.label} tone={burst.tone} />}

      {/* Header Info */}
      <div className="flex items-center justify-between gap-2 rounded-2xl bg-slate-900/85 border border-rose-400/25 px-3 py-2 shadow-lg">
        <div className="flex items-center gap-2 min-w-0">
          <span className="px-2 py-0.5 rounded-lg bg-rose-500/20 border border-rose-400/40 text-rose-200 text-[11px] font-bold shrink-0">
            핸드 #{snapshot.handNumber || 1}
          </span>
          <span className="text-xs sm:text-sm font-bold text-white truncate">
            {snapshot.lastEventBanner || '상대 카드를 읽고 심리전 베팅을 하세요!'}
          </span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {snapshot.turnDeadline && snapshot.phase === 'BETTING' && (
            <span className="px-2 py-0.5 rounded-lg bg-slate-800 border border-amber-400/40 font-mono text-xs font-bold text-amber-300">
              {remainingSec}s
            </span>
          )}
          <span className="text-[11px] text-amber-300 font-bold">
            앤티 {snapshot.ante.toLocaleString()}
          </span>
        </div>
      </div>

      {/* Main Felt Arena */}
      <div className="relative flex-1 min-h-0 rounded-3xl border-4 border-amber-700/60 bg-[radial-gradient(circle_at_50%_40%,#14532d_0%,#052e16_68%,#022c22_100%)] shadow-2xl p-3 sm:p-5 flex flex-col justify-between gap-3 overflow-y-auto">
        {/* Opponents Row */}
        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-start justify-center gap-2.5 sm:gap-5">
          {opponents.map((seat) => {
            const isWinner = snapshot.phase === 'SHOWDOWN' && winnerSet.has(seat.playerId);
            return (
              <div
                key={seat.playerId}
                className={`flex flex-col items-center gap-1.5 rounded-2xl p-2 sm:p-2.5 transition ${
                  seat.isTurn
                    ? 'bg-amber-400/15 ring-2 ring-amber-300'
                    : isWinner
                      ? 'bg-emerald-400/20 ring-2 ring-emerald-300'
                      : 'bg-slate-950/35'
                }`}
              >
                <ForeheadCard
                  card={seat.card}
                  folded={seat.folded}
                  winner={isWinner}
                  size="sm"
                />
                <div className="text-center min-w-[92px]">
                  <div className="text-xs font-bold text-white truncate max-w-[110px]">
                    {seat.isDealer ? '🟡 ' : ''}
                    {seat.name}
                  </div>
                  <div className="text-[11px] font-mono text-amber-300">
                    {seat.chips.toLocaleString()}
                  </div>
                  {seat.lastActionText && (
                    <div className="text-[10px] font-semibold text-emerald-200 truncate max-w-[115px]">
                      {seat.lastActionText}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
          {opponents.length === 0 && snapshot.youSeatIndex >= 0 && (
            <button
              type="button"
              onClick={onAddBot}
              className="rounded-xl border border-dashed border-amber-300/40 bg-slate-950/40 px-4 py-3 text-xs font-bold text-amber-200"
            >
              + AI 상대 추가
            </button>
          )}
        </div>

        {/* Center Pot Area */}
        <div className="flex flex-col items-center justify-center gap-1.5 py-2">
          <div className="inline-flex items-center gap-2 rounded-2xl bg-slate-950/75 border border-amber-400/40 px-5 py-2 shadow-xl">
            <span className="text-[11px] font-bold text-amber-200/80 uppercase tracking-wider">POT</span>
            <span className="text-xl sm:text-2xl font-mono font-black text-amber-300">
              {snapshot.totalPot.toLocaleString()}
            </span>
          </div>
          {snapshot.penaltyPot > 0 && (
            <div className="inline-flex items-center gap-1 rounded-full bg-rose-600/30 border border-rose-400/60 px-3 py-0.5 text-[11px] font-bold text-rose-200">
              <AlertTriangle className="w-3 h-3" /> 10 페널티 누적 +{snapshot.penaltyPot.toLocaleString()}
            </div>
          )}
          <div className="text-[11px] text-emerald-200/80">
            10 카드로 폴드 시 앤티 × 5 ({(snapshot.ante * 5).toLocaleString()}) 페널티
          </div>

          {snapshot.phase === 'WAITING' && (
            <div className="flex flex-wrap items-center justify-center gap-2 mt-2">
              <button
                type="button"
                onClick={onAddBot}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-slate-500 px-4 py-2 text-xs font-bold text-white"
              >
                <Users className="w-3.5 h-3.5" /> AI 봇 추가
              </button>
              <button
                type="button"
                onClick={onStartGame}
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 px-5 py-2 text-xs font-black text-slate-950 shadow-lg"
              >
                <Play className="w-3.5 h-3.5" /> 게임 시작
              </button>
            </div>
          )}

          {snapshot.phase === 'SHOWDOWN' && (
            <div className="flex flex-col items-center gap-1.5 mt-1">
              <div className="text-sm sm:text-base font-extrabold text-amber-200">
                {snapshot.lastEventBanner}
              </div>
              <button
                type="button"
                onClick={onNextHand}
                className="rounded-xl bg-amber-400 hover:bg-amber-300 px-4 py-1.5 text-xs font-black text-slate-950"
              >
                다음 핸드
              </button>
            </div>
          )}
        </div>

        {/* Viewer's Own Seat */}
        <div className="flex flex-col items-center gap-2">
          {mySeat ? (
            <div
              className={`flex flex-col sm:flex-row items-center gap-3 rounded-2xl px-4 py-2.5 border ${
                isMyTurn
                  ? 'bg-amber-400/20 border-amber-300 shadow-lg shadow-amber-950/50'
                  : 'bg-slate-950/55 border-emerald-500/35'
              }`}
            >
              <ForeheadCard
                card={mySeat.card}
                hiddenSelf={snapshot.phase === 'BETTING' && !mySeat.folded}
                folded={mySeat.folded}
                winner={snapshot.phase === 'SHOWDOWN' && winnerSet.has(mySeat.playerId)}
                size="lg"
              />
              <div className="text-center sm:text-left">
                <div className="text-sm font-extrabold text-white">
                  {mySeat.isDealer ? '🟡 ' : ''}
                  {mySeat.name}
                </div>
                <div className="text-base font-mono font-black text-amber-300">
                  {mySeat.chips.toLocaleString()}
                </div>
                <div className="text-[11px] text-emerald-200">
                  {snapshot.phase === 'BETTING'
                    ? '내 카드는 비공개입니다'
                    : mySeat.lastActionText || '대기'}
                </div>
                {mySeat.lastWonAmount > 0 && snapshot.phase === 'SHOWDOWN' && (
                  <div className="text-xs font-extrabold text-amber-200 mt-0.5">
                    +{mySeat.lastWonAmount.toLocaleString()} 획득!
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-center gap-2">
              <span className="text-xs text-emerald-100/90 font-semibold">
                관전 중 (모든 카드가 공개됩니다)
              </span>
              {snapshot.seats.map((s, idx) =>
                !s ? (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => onSitDown(idx)}
                    className="rounded-lg bg-amber-400 hover:bg-amber-300 px-3 py-1 text-xs font-bold text-slate-950"
                  >
                    좌석 {idx + 1} 착석
                  </button>
                ) : null
              )}
            </div>
          )}
        </div>
      </div>

      {/* Betting Action Bar (always mounted with fixed height to prevent table jump) */}
      <div className="flex h-[108px] sm:h-[104px] shrink-0 flex-col justify-center gap-2 rounded-2xl bg-slate-900/95 border border-amber-400/35 p-2.5 shadow-xl">
        {isMyTurn ? (
          <>
          {(va.canBet || va.canRaise) && (
            <div className="flex items-center gap-2">
              <input
                type="range"
                min={minRaiseTarget}
                max={va.maxBetTo}
                step={Math.max(10, Math.round(snapshot.ante / 2))}
                value={Math.max(minRaiseTarget, Math.min(va.maxBetTo, raiseAmount))}
                onChange={(e) => setRaiseAmount(Number(e.target.value))}
                className="flex-1 accent-amber-400"
              />
              <BetAmountInput
                value={Math.max(minRaiseTarget, Math.min(va.maxBetTo, raiseAmount))}
                min={minRaiseTarget}
                max={va.maxBetTo}
                onCommit={setRaiseAmount}
                ariaLabel="직접 베팅 금액"
                className="w-20 rounded border border-amber-400/35 bg-slate-950 px-1.5 py-1 text-right font-mono text-xs font-bold text-amber-300 focus:border-amber-300 focus:outline-none"
              />
              <button
                type="button"
                onClick={() =>
                  setRaiseAmount(Math.min(va.maxBetTo, Math.max(minRaiseTarget, snapshot.currentBet + Math.floor(snapshot.totalPot / 2))))
                }
                className="hidden sm:inline rounded-lg bg-slate-800 border border-slate-600 px-2 py-1 text-[10px] font-bold text-slate-200"
              >
                하프
              </button>
            </div>
          )}
          <div className="grid grid-cols-4 gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => onAction('FOLD')}
              className="rounded-xl bg-rose-600 hover:bg-rose-500 py-2.5 text-xs sm:text-sm font-extrabold text-white"
            >
              폴드
            </button>
            {va.canCheck ? (
              <button
                type="button"
                onClick={() => onAction('CHECK')}
                className="rounded-xl bg-emerald-600 hover:bg-emerald-500 py-2.5 text-xs sm:text-sm font-extrabold text-white"
              >
                체크
              </button>
            ) : (
              <button
                type="button"
                disabled={!va.canCall}
                onClick={() => onAction('CALL')}
                className="rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-40 py-2.5 text-xs sm:text-sm font-extrabold text-white"
              >
                콜 {va.callAmount.toLocaleString()}
              </button>
            )}
            <button
              type="button"
              disabled={!va.canBet && !va.canRaise}
              onClick={() =>
                onAction(
                  va.canBet ? 'BET' : 'RAISE',
                  Math.max(minRaiseTarget, Math.min(va.maxBetTo, raiseAmount))
                )
              }
              className="rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-40 py-2.5 text-xs sm:text-sm font-extrabold text-slate-950"
            >
              {va.canBet ? '베팅' : '레이즈'}
            </button>
            <button
              type="button"
              disabled={!va.canAllIn}
              onClick={() => onAction('ALL_IN')}
              className="rounded-xl bg-purple-600 hover:bg-purple-500 disabled:opacity-40 py-2.5 text-xs sm:text-sm font-extrabold text-white"
            >
              올인
            </button>
          </div>
          </>
        ) : (
          <div className="flex h-full items-center justify-center text-xs sm:text-sm font-semibold text-emerald-100/75">
            {snapshot.phase === 'SHOWDOWN'
              ? '쇼다운 결과를 확인하는 중입니다...'
              : snapshot.phase === 'WAITING'
                ? '게임 시작을 기다리는 중입니다...'
                : '다른 플레이어의 베팅을 기다리는 중입니다...'}
          </div>
        )}
      </div>
    </div>
  );
};
