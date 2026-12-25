import React, { useEffect, useMemo, useState } from 'react';
import type { ActionKind, TableSnapshot } from '../../poker/types';
import { BetAmountInput } from '../BetAmountInput';
import { AudioControlButton } from '../AudioControls';
import { TableHeaderExit } from '../TableHeaderExit';
import { isHandActivelyInProgress } from '../../utils/tableUxLogic';
import { maskHoldemHandHint } from '../../utils/casinoStageLogic';
import { pokerSound } from '../../utils/sound';
import type { Holdem3DLabel } from '../../holdem3d/world';

interface Holdem3DHudProps {
  snapshot: TableSnapshot;
  labels: Holdem3DLabel[];
  muted: boolean;
  holeRevealed: boolean;
  fps: number;
  onToggleMuted: () => void;
  onAction: (action: ActionKind, amount?: number) => void;
  onLeave: () => void;
  onRebuy: () => void;
  onRevealCards: () => void;
}

export const Holdem3DHud: React.FC<Holdem3DHudProps> = ({
  snapshot,
  labels,
  muted,
  holeRevealed,
  fps,
  onToggleMuted,
  onAction,
  onLeave,
  onRebuy,
  onRevealCards,
}) => {
  const valid = snapshot.validActions;
  const bb = snapshot.settings.bigBlind;
  const hero = snapshot.youSeatIndex >= 0 ? snapshot.seats[snapshot.youSeatIndex] : null;
  const [raiseAmount, setRaiseAmount] = useState(valid?.minRaiseTo ?? bb);
  const [remain, setRemain] = useState<number | null>(null);

  useEffect(() => {
    if (valid?.minRaiseTo) setRaiseAmount(valid.minRaiseTo);
  }, [valid?.minRaiseTo, snapshot.handNumber, snapshot.street]);

  useEffect(() => {
    if (!snapshot.turnDeadline) {
      setRemain(null);
      return;
    }
    const tick = () => {
      const ms = snapshot.turnDeadline! - Date.now() + (snapshot.serverNow ? Date.now() - snapshot.serverNow : 0);
      setRemain(Math.max(0, Math.ceil((snapshot.turnDeadline! - snapshot.serverNow) / 1000)));
      void ms;
    };
    tick();
    const id = window.setInterval(() => {
      const left = Math.max(0, Math.ceil((snapshot.turnDeadline! - Date.now()) / 1000));
      setRemain(left);
    }, 250);
    return () => window.clearInterval(id);
  }, [snapshot.turnDeadline, snapshot.serverNow]);

  const hint = maskHoldemHandHint(
    snapshot.yourHandHint,
    holeRevealed,
    snapshot.street === 'SHOWDOWN' || Boolean(hero?.folded)
  );

  const potLabel = useMemo(() => snapshot.totalPot.toLocaleString(), [snapshot.totalPot]);

  return (
    <div className="holdem3d-hud pointer-events-none absolute inset-0 z-20 font-[Pretendard,sans-serif] text-[#F5F2EB]">
      {labels.map((label) => (
        <div
          key={label.id}
          className={`absolute -translate-x-1/2 -translate-y-full rounded-md border px-2 py-0.5 text-[11px] shadow-lg ${
            label.active
              ? 'border-[#D4AF37] bg-[#1A1408]/88 text-[#F5E0A3]'
              : 'border-white/15 bg-black/55 text-white'
          } ${label.folded ? 'opacity-45' : ''}`}
          style={{ left: label.x, top: label.y }}
        >
          <div className="font-bold leading-tight">{label.name}</div>
          <div className="tabular-nums text-[10px] text-[#F5E0A3]">{label.chips.toLocaleString()}</div>
        </div>
      ))}

      <div className="absolute left-3 top-3 rounded-xl border border-[#D4AF37]/35 bg-black/50 px-3 py-2 text-xs backdrop-blur-sm">
        <div className="font-bold tracking-wide text-[#F5E0A3]">로열 미라지 · 테이블 3</div>
        <div className="mt-0.5 tabular-nums text-[#E8E0D0]">
          팟 {potLabel} · 블라인드 {snapshot.settings.smallBlind}/{snapshot.settings.bigBlind}
        </div>
        {hint && <div className="mt-0.5 text-[11px] text-white/80">{hint}</div>}
        {remain !== null && snapshot.street !== 'WAITING' && snapshot.street !== 'SHOWDOWN' && (
          <div className="mt-0.5 text-[11px] text-amber-200">남은 시간 {remain}초</div>
        )}
      </div>

      <div className="pointer-events-auto absolute right-3 top-3 flex items-center gap-2">
        <AudioControlButton muted={muted} onToggleMuted={onToggleMuted} tone="emerald" />
        <TableHeaderExit
          onLeave={onLeave}
          seated={snapshot.youSeatIndex >= 0}
          handInProgress={isHandActivelyInProgress('holdem', snapshot.street)}
          tone="emerald"
        />
      </div>

      <div className="pointer-events-none absolute bottom-24 left-1/2 -translate-x-1/2 text-[11px] text-white/70">
        {snapshot.youSeatIndex >= 0 && !holeRevealed && snapshot.street !== 'WAITING' && snapshot.street !== 'SHOWDOWN'
          ? '홀카드를 위로 밀어 확인하세요'
          : null}
      </div>

      <div className="pointer-events-auto absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/40 to-transparent px-3 pb-3 pt-8">
        {hero && hero.chips <= 0 && (snapshot.street === 'WAITING' || snapshot.street === 'SHOWDOWN' || hero.folded) && (
          <button
            type="button"
            onClick={onRebuy}
            className="mb-2 rounded-lg bg-emerald-500 px-3 py-2 text-xs font-bold text-emerald-950"
          >
            리바인 (+{snapshot.settings.startingChips.toLocaleString()})
          </button>
        )}

        {snapshot.street === 'SHOWDOWN' && (
          <button
            type="button"
            onClick={onRevealCards}
            className="mb-2 mr-2 rounded-lg border border-[#D4AF37]/50 bg-[#1A1408] px-3 py-2 text-xs font-bold text-[#F5E0A3]"
          >
            카드 공개
          </button>
        )}

        {valid ? (
          <div className="flex flex-col gap-2">
            {valid.canRaise && (
              <div className="flex flex-wrap items-center gap-2">
                <BetAmountInput
                  value={raiseAmount}
                  min={valid.minRaiseTo}
                  max={valid.maxRaiseTo}
                  onCommit={setRaiseAmount}
                  ariaLabel="직접 베팅 금액"
                  className="w-24 rounded-lg border border-white/20 bg-black/50 px-2 py-2 text-sm font-bold text-[#F5E0A3]"
                />
                <input
                  type="range"
                  min={valid.minRaiseTo}
                  max={valid.maxRaiseTo}
                  step={Math.max(10, Math.floor(bb / 2))}
                  value={raiseAmount}
                  onChange={(e) => setRaiseAmount(Number(e.target.value))}
                  className="h-8 flex-1"
                  aria-label="베팅 금액 슬라이더"
                />
              </div>
            )}
            <div className="grid grid-cols-4 gap-2">
              <button
                type="button"
                data-action="fold"
                onClick={() => {
                  pokerSound.playBettingAction('FOLD', false, true);
                  onAction('FOLD');
                }}
                className="rounded-lg border border-rose-400/40 bg-[#2A1215] py-2.5 text-sm font-bold text-rose-100"
              >
                폴드
              </button>
              {valid.canCheck ? (
                <button
                  type="button"
                  data-action="check"
                  onClick={() => {
                    pokerSound.playBettingAction('CHECK', false, true);
                    onAction('CHECK');
                  }}
                  className="rounded-lg border border-emerald-400/40 bg-[#0E3323] py-2.5 text-sm font-bold text-emerald-50"
                >
                  체크
                </button>
              ) : (
                <button
                  type="button"
                  data-action="call"
                  onClick={() => {
                    pokerSound.playBettingAction('CALL', false, true);
                    onAction('CALL');
                  }}
                  className="rounded-lg border border-emerald-400/40 bg-[#0E3323] py-2.5 text-sm font-bold text-emerald-50"
                >
                  콜 {valid.callAmount.toLocaleString()}
                </button>
              )}
              {valid.canRaise ? (
                <button
                  type="button"
                  data-action="raise"
                  onClick={() => {
                    const kind: ActionKind = raiseAmount >= valid.maxRaiseTo ? 'ALL_IN' : valid.isBet ? 'BET' : 'RAISE';
                    pokerSound.playBettingAction(kind, raiseAmount >= bb * 4, true);
                    onAction(kind === 'ALL_IN' ? 'RAISE' : kind, raiseAmount);
                  }}
                  className="rounded-lg bg-[#D4AF37] py-2.5 text-sm font-extrabold text-[#09120E]"
                >
                  {valid.isBet ? '벳' : '레이즈'} {raiseAmount.toLocaleString()}
                </button>
              ) : (
                <button type="button" disabled className="rounded-lg bg-white/10 py-2.5 text-sm text-white/40">
                  레이즈
                </button>
              )}
              <button
                type="button"
                data-action="allin"
                onClick={() => {
                  pokerSound.playBettingAction('ALL_IN', true, true);
                  onAction('ALL_IN');
                }}
                className="rounded-lg bg-rose-600 py-2.5 text-sm font-extrabold text-white"
              >
                올인
              </button>
            </div>
          </div>
        ) : (
          <div className="text-center text-xs text-white/70">
            {hero?.isTurn ? '' : snapshot.street === 'SHOWDOWN' ? '쇼다운' : '상대 차례'}
          </div>
        )}
        <div className="mt-1 text-right text-[10px] text-white/35">{fps > 0 ? `${Math.round(fps)} FPS` : ''}</div>
      </div>
    </div>
  );
};
