import React, { useEffect, useMemo, useState } from 'react';
import { Minus, Plus, RotateCcw } from 'lucide-react';
import type { ActionKind, TableSnapshot } from '../../poker/types';
import { BetAmountInput } from '../BetAmountInput';
import { AudioControlButton } from '../AudioControls';
import { TableHeaderExit } from '../TableHeaderExit';
import { isHandActivelyInProgress } from '../../utils/tableUxLogic';
import { maskHoldemHandHint } from '../../utils/casinoStageLogic';
import { pokerSound } from '../../utils/sound';
import type { Holdem3DLabel } from '../../holdem3d/world';
import { isHoldem3DDebugEnabled } from '../../holdem3d/debug';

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
    const id = window.setInterval(() => {
      setRemain(Math.max(0, Math.ceil((snapshot.turnDeadline! - Date.now()) / 1000)));
    }, 250);
    setRemain(Math.max(0, Math.ceil((snapshot.turnDeadline - Date.now()) / 1000)));
    return () => window.clearInterval(id);
  }, [snapshot.turnDeadline, snapshot.serverNow]);

  const hint = maskHoldemHandHint(
    snapshot.yourHandHint,
    holeRevealed,
    snapshot.street === 'SHOWDOWN' || Boolean(hero?.folded)
  );

  const streetKo =
    snapshot.street === 'PREFLOP'
      ? '프리플랍'
      : snapshot.street === 'FLOP'
        ? '플랍'
        : snapshot.street === 'TURN'
          ? '턴'
          : snapshot.street === 'RIVER'
            ? '리버'
            : snapshot.street === 'SHOWDOWN'
              ? '쇼다운'
              : '대기';

  const potLabel = useMemo(() => snapshot.totalPot.toLocaleString(), [snapshot.totalPot]);
  const turnSeat = snapshot.seats.find((s) => s?.isTurn);
  const boardLabel = snapshot.communityCards
    .map((card) => `${card.rank === 14 ? 'A' : card.rank === 13 ? 'K' : card.rank === 12 ? 'Q' : card.rank === 11 ? 'J' : card.rank}${card.suit === 'h' ? '♥' : card.suit === 'd' ? '♦' : card.suit === 'c' ? '♣' : '♠'}`)
    .join(' ');
  const showDebugFps = isHoldem3DDebugEnabled();

  return (
    <div className="holdem3d-hud pointer-events-none absolute inset-0 z-20 text-[#F5F2EB]">
      {labels.map((label) => (
        <div
          key={label.id}
          className={`absolute -translate-x-1/2 -translate-y-full rounded-xl border px-2.5 py-1 shadow-lg backdrop-blur-md ${
            label.active
              ? 'border-[#D4AF37] bg-[#1A1408]/90 text-[#F5E0A3]'
              : 'border-white/15 bg-black/60 text-white'
          } ${label.folded ? 'opacity-45' : ''}`}
          style={{ left: label.x, top: label.y }}
        >
          <div className="text-[13px] font-extrabold leading-tight">{label.name}</div>
          <div className="tabular-nums text-[12px] font-bold text-[#F5E0A3]">{label.chips.toLocaleString()}</div>
        </div>
      ))}

      <div className="absolute left-3 top-3 flex flex-col gap-2 short:left-2 short:top-2">
        <div className="min-w-[15.5rem] rounded-2xl border border-[#D4AF37]/45 bg-[#120E0A]/88 px-4 py-3 shadow-xl backdrop-blur-md short:min-w-0 short:px-2.5 short:py-2">
          <div className="text-[12px] font-extrabold tracking-[0.18em] text-[#F5E0A3]">로열 미라지 · 테이블 3</div>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-2 rounded-full border border-[#D4AF37]/55 bg-[#D4AF37]/18 px-3 py-1.5 text-base font-extrabold text-[#F5E0A3]">
              <span className="relative inline-flex h-5 w-5 items-center justify-center rounded-full border-2 border-dashed border-[#F5E0A3] bg-[#C81E2B] shadow-[0_0_0_2px_rgba(212,175,55,0.35)]" />
              팟 {potLabel}
            </span>
            <span className="text-[15px] font-extrabold tabular-nums text-[#F5F2EB]">
              블라인드 {snapshot.settings.smallBlind}/{snapshot.settings.bigBlind}
            </span>
          </div>
          <div className="mt-1.5 text-[15px] font-extrabold text-white">
            {streetKo}
            {turnSeat ? ` · ${turnSeat.name} 차례` : ''}
            {remain !== null && snapshot.street !== 'WAITING' && snapshot.street !== 'SHOWDOWN'
              ? ` · ${remain}초`
              : ''}
          </div>
          {hint && <div className="mt-1 text-[14px] font-extrabold text-[#F5E0A3]">{hint}</div>}
          {boardLabel && (
            <div className="mt-1 text-[15px] font-extrabold tracking-wide text-white short:text-[13px]">{boardLabel}</div>
          )}
        </div>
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

      <div className="pointer-events-none absolute bottom-[11.4rem] left-1/2 -translate-x-1/2 rounded-full border border-[#D4AF37]/35 bg-black/45 px-3 py-1 text-[14px] font-extrabold text-[#F5E0A3] short:bottom-[5.6rem]">
        {snapshot.youSeatIndex >= 0 && !holeRevealed && snapshot.street !== 'WAITING' && snapshot.street !== 'SHOWDOWN'
          ? '홀카드를 위로 밀어 확인하세요'
          : null}
      </div>

      <div className="pointer-events-auto absolute inset-x-0 bottom-0 px-3 pb-2 short:px-2 short:pb-1">
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-1.5 rounded-2xl border border-[#D4AF37]/60 bg-[#100C08]/92 p-2.5 shadow-[0_16px_40px_rgba(0,0,0,0.5)] backdrop-blur-md short:gap-1 short:p-1.5">
          {hero && hero.chips <= 0 && (snapshot.street === 'WAITING' || snapshot.street === 'SHOWDOWN' || hero.folded) && (
            <button
              type="button"
              onClick={onRebuy}
              className="rounded-lg bg-emerald-500 px-3 py-2 text-sm font-extrabold text-emerald-950"
            >
              리바인 (+{snapshot.settings.startingChips.toLocaleString()})
            </button>
          )}

          {snapshot.street === 'SHOWDOWN' && (
            <button
              type="button"
              onClick={onRevealCards}
              className="self-start rounded-lg border border-[#D4AF37]/50 bg-[#1A1408] px-3 py-2 text-sm font-extrabold text-[#F5E0A3]"
            >
              카드 공개
            </button>
          )}

          {valid ? (
            <>
              {valid.canRaise && (
                <div className="flex flex-col gap-2 short:gap-1">
                  <div className="flex flex-wrap items-center gap-1.5 short:hidden">
                    {[
                      { label: `+${bb}`, delta: bb, bg: 'bg-[#0284C7] border-[#BAE6FD]' },
                      { label: `+${bb * 3}`, delta: bb * 3, bg: 'bg-[#C81E2B] border-[#FECACA]' },
                      { label: `+${bb * 5}`, delta: bb * 5, bg: 'bg-[#6D28D9] border-[#DDD6FE]' },
                      { label: `+${bb * 10}`, delta: bb * 10, bg: 'bg-[#1F2937] border-[#E5E7EB]' },
                    ].map((chip) => (
                      <button
                        key={chip.label}
                        type="button"
                        onClick={() => {
                          pokerSound.playChipClick();
                          setRaiseAmount((v) => Math.min(valid.maxRaiseTo, Math.max(valid.minRaiseTo, v + chip.delta)));
                        }}
                        className={`inline-flex items-center justify-center rounded-full border-2 border-dashed px-2.5 py-1 text-[12px] font-extrabold text-white shadow-md ${chip.bg}`}
                      >
                        {chip.label}
                      </button>
                    ))}
                    {[
                      { label: '최소', val: valid.minRaiseTo },
                      { label: '1/2 팟', val: Math.min(valid.maxRaiseTo, Math.max(valid.minRaiseTo, Math.round((snapshot.currentBet + snapshot.totalPot * 0.5) / 10) * 10)) },
                      { label: '3/4 팟', val: Math.min(valid.maxRaiseTo, Math.max(valid.minRaiseTo, Math.round((snapshot.currentBet + snapshot.totalPot * 0.75) / 10) * 10)) },
                      { label: '팟', val: Math.min(valid.maxRaiseTo, Math.max(valid.minRaiseTo, Math.round((snapshot.currentBet + snapshot.totalPot) / 10) * 10)) },
                    ].map((preset) => (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => {
                          pokerSound.playChipClick();
                          setRaiseAmount(preset.val);
                        }}
                        className={`rounded-lg border px-2 py-1 text-[12px] font-bold ${
                          raiseAmount === preset.val
                            ? 'border-[#D4AF37] bg-[#D4AF37]/25 text-[#F5E0A3]'
                            : 'border-white/15 bg-[#0D1A14] text-[#C4CEC8]'
                        }`}
                      >
                        {preset.label}
                      </button>
                    ))}
                    <button
                      type="button"
                      aria-label="베팅 금액 초기화"
                      onClick={() => {
                        pokerSound.playChipClick();
                        setRaiseAmount(valid.minRaiseTo);
                      }}
                      className="rounded-lg border border-white/15 bg-[#0D1A14] p-1.5 text-[#9AA8A0]"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      aria-label="베팅 금액 감소"
                      onClick={() => {
                        pokerSound.playChipClick();
                        setRaiseAmount((v) => Math.max(valid.minRaiseTo, v - bb));
                      }}
                      className="rounded-lg border border-white/15 bg-[#0D1A14] p-2 text-[#C4CEC8]"
                    >
                      <Minus className="h-4 w-4" />
                    </button>
                    <BetAmountInput
                      value={raiseAmount}
                      min={valid.minRaiseTo}
                      max={valid.maxRaiseTo}
                      onCommit={setRaiseAmount}
                      ariaLabel="직접 베팅 금액"
                      className="w-28 rounded-lg border border-[#D4AF37]/40 bg-[#0D1A14] px-2 py-2 text-base font-extrabold text-[#F5E0A3]"
                    />
                    <button
                      type="button"
                      aria-label="베팅 금액 증가"
                      onClick={() => {
                        pokerSound.playChipClick();
                        setRaiseAmount((v) => Math.min(valid.maxRaiseTo, v + bb));
                      }}
                      className="rounded-lg border border-white/15 bg-[#0D1A14] p-2 text-[#C4CEC8]"
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                    <div className="ml-auto hidden text-[13px] font-extrabold tabular-nums text-[#F5E0A3] sm:block short:hidden">
                      {raiseAmount.toLocaleString()}
                    </div>
                  </div>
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
                  className="rounded-xl border border-[#E8B4B4]/30 bg-gradient-to-b from-[#8E2430] to-[#5C141C] py-2.5 text-[16px] font-extrabold text-white shadow-md short:py-1.5 short:text-sm"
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
                      className="rounded-xl border border-[#9BE7C4]/30 bg-gradient-to-b from-[#1F8A58] to-[#0E5A38] py-2.5 text-[16px] font-extrabold text-white shadow-md short:py-1.5 short:text-sm"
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
                    className="rounded-xl border border-[#9BE7C4]/30 bg-gradient-to-b from-[#1F8A58] to-[#0E5A38] py-2.5 text-[16px] font-extrabold text-white shadow-md short:py-1.5 short:text-sm"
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
                    className="rounded-xl bg-gradient-to-b from-[#F0D78C] to-[#C9A227] py-2.5 text-[16px] font-extrabold text-[#09120E] shadow-[0_4px_14px_rgba(212,175,55,0.35)] short:py-1.5 short:text-sm"
                  >
                    {valid.isBet ? '벳' : '레이즈'} {raiseAmount.toLocaleString()}
                  </button>
                ) : (
                  <button type="button" disabled className="rounded-xl bg-white/10 py-2 text-sm font-bold text-white/35">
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
                  className="rounded-xl bg-gradient-to-b from-[#F43F5E] to-[#BE123C] py-2.5 text-[16px] font-extrabold text-white shadow-md short:py-1.5 short:text-sm"
                >
                  올인
                </button>
              </div>
            </>
          ) : (
            <div className="py-1 text-center text-sm font-bold text-white/75">
              {snapshot.street === 'SHOWDOWN' ? '쇼다운' : '상대 차례'}
            </div>
          )}
          {showDebugFps && (
            <div className="text-right text-[10px] text-white/25">{fps > 0 ? `${Math.round(fps)} FPS` : ''}</div>
          )}
        </div>
      </div>
    </div>
  );
};
