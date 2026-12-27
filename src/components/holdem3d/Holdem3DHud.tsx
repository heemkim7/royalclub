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
import {
  HUD_TAP_MIN_PX,
  HUD_TOAST_MS,
  nextRaiseDrawer,
  portraitRaiseDrawerBottomPx,
} from '../../holdem3d/hudLayout';
import { layoutSeatCards, seatActionLabel } from '../../holdem3d/seatCards';
import { formatCardLabel } from '../../holdem3d/cardFace';
import { portraitForSeat } from '../../holdem3d/portraits';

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

const glass =
  'border border-[#D4AF37]/35 bg-[#120E0A]/55 shadow-lg backdrop-blur-md';

function SeatAvatar({ name, visual, dealer }: { name: string; visual: number; dealer?: boolean }) {
  return (
    <img
      src={portraitForSeat(name, visual, dealer)}
      alt=""
      className="h-full w-full object-cover"
      draggable={false}
    />
  );
}

function CardPill({ label }: { label: string }) {
  const red = label.includes('♥') || label.includes('♦');
  return (
    <span
      data-card-pill="true"
      className={`inline-flex min-w-[1.7rem] items-center justify-center rounded-md border border-[#E7D7B0] bg-[#F7F1E4] px-1 py-0.5 text-[12px] font-black leading-none ${
        red ? 'text-[#C4122E]' : 'text-[#1A1A1A]'
      }`}
    >
      {label}
    </span>
  );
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
  const [raiseOpen, setRaiseOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [viewport, setViewport] = useState({ w: 1280, h: 800 });

  useEffect(() => {
    if (valid?.minRaiseTo) setRaiseAmount(valid.minRaiseTo);
  }, [valid?.minRaiseTo, snapshot.handNumber, snapshot.street]);

  useEffect(() => {
    if (!valid) setRaiseOpen((open) => nextRaiseDrawer(open, 'turn-end'));
  }, [valid]);

  useEffect(() => {
    const update = () => setViewport({ w: window.innerWidth, h: window.innerHeight });
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);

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

  const squeezeHint =
    snapshot.youSeatIndex >= 0 &&
    !holeRevealed &&
    snapshot.street !== 'WAITING' &&
    snapshot.street !== 'SHOWDOWN';

  useEffect(() => {
    if (!squeezeHint) {
      setToast(null);
      return;
    }
    setToast('홀카드를 위로 밀어 확인하세요');
    const id = window.setTimeout(() => setToast(null), HUD_TOAST_MS);
    return () => window.clearTimeout(id);
  }, [squeezeHint, snapshot.handNumber]);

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
  const showDebugFps = isHoldem3DDebugEnabled();
  const myTurn = Boolean(valid);

  const commitRaise = () => {
    if (!valid?.canRaise) return;
    const kind: ActionKind = raiseAmount >= valid.maxRaiseTo ? 'ALL_IN' : valid.isBet ? 'BET' : 'RAISE';
    pokerSound.playBettingAction(kind, raiseAmount >= bb * 4, true);
    onAction(kind === 'ALL_IN' ? 'RAISE' : kind, raiseAmount);
    setRaiseOpen((open) => nextRaiseDrawer(open, 'confirm'));
  };

  return (
    <div className="holdem3d-hud pointer-events-none absolute inset-0 z-20 text-[#F5F2EB]">
      {layoutSeatCards(
        labels.map((label) => ({ id: label.id, x: label.x, y: label.y, dealer: label.dealer })),
        viewport.w,
        viewport.h,
      ).map((place) => {
        const label = labels.find((item) => item.id === place.id);
        if (!label) return null;
        const pill = label.dealer ? '딜러' : seatActionLabel(label.action, label.winner);
        return (
          <div
            key={label.id}
            data-nameplate="true"
            data-seat-card={label.dealer ? 'dealer' : 'opponent'}
            className={`absolute box-border flex ${viewport.h > viewport.w ? 'flex-col justify-start' : 'items-center'} gap-1 overflow-visible rounded-2xl border px-1.5 py-1.5 shadow-lg backdrop-blur-md ${
              label.active
                ? 'border-[#F0D78C] bg-[#1A1408]/78 text-[#F5E0A3]'
                : 'border-[#D4AF37]/35 bg-[#120E0A]/72 text-white'
            } ${label.folded ? 'opacity-50' : ''}`}
            style={{ left: place.left, top: place.top, width: place.width, height: place.height }}
          >
            <div
              className={`relative shrink-0 overflow-hidden rounded-full ring-2 ring-[#D4AF37] ${
                viewport.w < 500 ? 'h-[42px] w-[42px]' : 'h-[52px] w-[52px]'
              } ${label.active ? 'shadow-[0_0_0_2px_#F0D78C]' : ''}`}
            >
              <SeatAvatar name={label.name} visual={label.visual ?? 0} dealer={label.dealer} />
              {label.active && remain !== null && (
                <span className="absolute inset-x-0 bottom-0 bg-black/55 text-center text-[8px] font-extrabold tabular-nums text-[#F5E0A3]">
                  {remain}
                </span>
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className={`font-extrabold leading-tight ${viewport.h > viewport.w ? 'text-[10px]' : 'truncate text-[11px]'}`}>
                {label.dealer ? 'Sophia' : label.name}
              </div>
              <div className="truncate text-[10px] font-bold tabular-nums text-[#F5E0A3]">
                {label.dealer ? '딜러' : label.chips.toLocaleString()}
              </div>
              {pill && (
                <div data-seat-pill="true" className="mt-0.5 inline-flex rounded-full bg-[#D4AF37]/18 px-1.5 text-[9px] font-extrabold text-[#F5E0A3]">
                  {pill}
                </div>
              )}
              {label.cards && label.cards.length === 2 && (
                <div className="mt-0.5 flex gap-0.5">
                  {label.cards.map((card) => (
                    <CardPill key={card} label={card} />
                  ))}
                </div>
              )}
            </div>
          </div>
        );
      })}

      <div
        data-hud-pill="true"
        className={`absolute left-2 top-2 flex max-w-[11.5rem] flex-col justify-center rounded-full px-3 ${glass}`}
        style={{ minHeight: HUD_TAP_MIN_PX }}
      >
        <div className="flex items-center gap-1.5 text-[12px] font-extrabold tabular-nums text-[#F5E0A3]">
          <span className="inline-flex h-3.5 w-3.5 rounded-full border border-dashed border-[#F5E0A3] bg-[#C81E2B]" />
          팟 {potLabel}
          <span className="text-white/80">
            {snapshot.settings.smallBlind}/{snapshot.settings.bigBlind}
          </span>
        </div>
        <div className="truncate text-[10px] font-bold text-white/85">
          {streetKo}
          {turnSeat ? ` · ${turnSeat.name}` : ''}
          {remain !== null && snapshot.street !== 'WAITING' && snapshot.street !== 'SHOWDOWN' ? ` · ${remain}초` : ''}
        </div>
        {hint && myTurn && <div className="truncate text-[10px] font-bold text-[#F5E0A3]">{hint}</div>}
      </div>

      <div className="pointer-events-auto absolute right-2 top-2 flex items-center gap-1.5 [&_button]:min-h-[44px] [&_button]:min-w-[44px]">
        <AudioControlButton muted={muted} onToggleMuted={onToggleMuted} tone="emerald" />
        <TableHeaderExit
          onLeave={onLeave}
          seated={snapshot.youSeatIndex >= 0}
          handInProgress={isHandActivelyInProgress('holdem', snapshot.street)}
          tone="emerald"
        />
      </div>

      {toast && (
        <div
          data-hud-toast="true"
          className={`absolute left-1/2 max-w-[16rem] -translate-x-1/2 rounded-full px-3 py-1 text-center text-[11px] font-extrabold text-[#F5E0A3] ${glass}`}
          style={{ bottom: viewport.h > viewport.w ? 78 : 58 }}
        >
          {toast}
        </div>
      )}

      {holeRevealed && hero?.holeCards && hero.holeCards.length === 2 && (
        <div
          data-hero-hand="true"
          className={`absolute left-1/2 flex -translate-x-1/2 items-center gap-1.5 rounded-2xl px-2 py-1.5 ${glass}`}
          style={{ bottom: viewport.h > viewport.w ? 78 : 58 }}
        >
          {hero.holeCards.map((card) => (
            <CardPill key={`${card.rank}${card.suit}`} label={formatCardLabel(card)} />
          ))}
        </div>
      )}

      <div
        data-hud-chips="true"
        className={`absolute bottom-2 left-2 flex flex-col justify-center rounded-2xl px-3 ${glass}`}
        style={{ minHeight: HUD_TAP_MIN_PX, minWidth: 96 }}
      >
        <div className="text-[10px] font-bold text-white/70">내 칩</div>
        <div className="tabular-nums text-[13px] font-extrabold text-[#F5E0A3]">
          {(hero?.chips ?? 0).toLocaleString()}
        </div>
      </div>

      <div
        className={`pointer-events-auto absolute right-2 flex flex-col items-end gap-1.5 ${
          viewport.h > viewport.w ? 'bottom-2' : 'bottom-2'
        }`}
      >
        {hero && hero.chips <= 0 && (snapshot.street === 'WAITING' || snapshot.street === 'SHOWDOWN' || hero.folded) && (
          <button
            type="button"
            onClick={onRebuy}
            className="min-h-[44px] rounded-xl bg-emerald-500 px-3 text-sm font-extrabold text-emerald-950"
          >
            리바인
          </button>
        )}

        {snapshot.street === 'SHOWDOWN' && (
          <button
            type="button"
            onClick={onRevealCards}
            className={`min-h-[44px] rounded-xl px-3 text-sm font-extrabold text-[#F5E0A3] ${glass}`}
          >
            카드 공개
          </button>
        )}

        {raiseOpen && valid?.canRaise && (
          <div
            data-raise-drawer="true"
            className={`w-[min(18.5rem,calc(100vw-1rem))] rounded-2xl ${
              viewport.h > viewport.w ? 'absolute right-0 p-1' : 'p-2'
            } ${glass}`}
            style={viewport.h > viewport.w ? { bottom: portraitRaiseDrawerBottomPx(viewport.h) } : undefined}
          >
            <div className={`${viewport.h > viewport.w ? 'mb-0.5' : 'mb-1.5'} flex flex-wrap gap-1`}>
              {[
                { label: `+${bb}`, delta: bb },
                { label: `+${bb * 3}`, delta: bb * 3 },
                { label: '1/2 팟', val: Math.min(valid.maxRaiseTo, Math.max(valid.minRaiseTo, Math.round((snapshot.currentBet + snapshot.totalPot * 0.5) / 10) * 10)) },
                { label: '팟', val: Math.min(valid.maxRaiseTo, Math.max(valid.minRaiseTo, Math.round((snapshot.currentBet + snapshot.totalPot) / 10) * 10)) },
              ].map((chip) => (
                <button
                  key={chip.label}
                  type="button"
                  onClick={() => {
                    pokerSound.playChipClick();
                    if ('delta' in chip && chip.delta) {
                      setRaiseAmount((v) => Math.min(valid.maxRaiseTo, Math.max(valid.minRaiseTo, v + chip.delta)));
                    } else if ('val' in chip && chip.val) {
                      setRaiseAmount(chip.val);
                    }
                  }}
                  className="min-h-[44px] rounded-full border border-[#D4AF37]/40 bg-black/35 px-2.5 text-[12px] font-extrabold text-[#F5E0A3]"
                >
                  {chip.label}
                </button>
              ))}
              <button
                type="button"
                aria-label="베팅 금액 초기화"
                onClick={() => {
                  pokerSound.playChipClick();
                  setRaiseAmount(valid.minRaiseTo);
                }}
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full border border-white/15 bg-black/35 text-[#F5E0A3]"
              >
                <RotateCcw className="h-4 w-4" />
              </button>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                aria-label="베팅 금액 감소"
                onClick={() => {
                  pokerSound.playChipClick();
                  setRaiseAmount((v) => Math.max(valid.minRaiseTo, v - bb));
                }}
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-white/15 bg-black/35"
              >
                <Minus className="h-4 w-4" />
              </button>
              <BetAmountInput
                value={raiseAmount}
                min={valid.minRaiseTo}
                max={valid.maxRaiseTo}
                onCommit={setRaiseAmount}
                ariaLabel="직접 베팅 금액"
                className="min-h-[44px] w-24 rounded-xl border border-[#D4AF37]/40 bg-black/40 px-2 text-base font-extrabold text-[#F5E0A3]"
              />
              <button
                type="button"
                aria-label="베팅 금액 증가"
                onClick={() => {
                  pokerSound.playChipClick();
                  setRaiseAmount((v) => Math.min(valid.maxRaiseTo, v + bb));
                }}
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-white/15 bg-black/35"
              >
                <Plus className="h-4 w-4" />
              </button>
              <button
                type="button"
                data-action="raise-confirm"
                onClick={commitRaise}
                className="min-h-[44px] flex-1 rounded-xl bg-gradient-to-b from-[#F0D78C] to-[#C9A227] px-2 text-[13px] font-extrabold text-[#09120E]"
              >
                {valid.isBet ? '벳' : '레이즈'} {raiseAmount.toLocaleString()}
              </button>
            </div>
          </div>
        )}

        {valid && (
          <div data-hud-presets="true" className="flex gap-1.5">
            {[
              {
                label: '1/2 팟',
                amount: Math.min(
                  valid.maxRaiseTo,
                  Math.max(valid.minRaiseTo, Math.round((snapshot.currentBet + snapshot.totalPot * 0.5) / 10) * 10),
                ),
              },
              {
                label: '팟',
                amount: Math.min(
                  valid.maxRaiseTo,
                  Math.max(valid.minRaiseTo, Math.round((snapshot.currentBet + snapshot.totalPot) / 10) * 10),
                ),
              },
            ].map((preset) => (
              <button
                key={preset.label}
                type="button"
                data-preset={preset.label}
                disabled={!valid.canRaise}
                onClick={() => {
                  if (!valid.canRaise) return;
                  const kind: ActionKind = preset.amount >= valid.maxRaiseTo ? 'ALL_IN' : valid.isBet ? 'BET' : 'RAISE';
                  pokerSound.playBettingAction(kind, true, true);
                  onAction(kind === 'ALL_IN' ? 'RAISE' : kind, preset.amount);
                }}
                className="min-h-[44px] rounded-full border border-[#D4AF37]/45 bg-[#1A1408]/80 px-3 text-[12px] font-extrabold text-[#F5E0A3] disabled:opacity-40"
              >
                {preset.label}
              </button>
            ))}
          </div>
        )}

        {valid ? (
          <div
            data-hud-actions="true"
            className={viewport.h > viewport.w ? 'flex flex-row gap-1.5' : 'grid grid-cols-2 gap-1.5'}
          >
            <button
              type="button"
              data-action="fold"
              onClick={() => {
                pokerSound.playBettingAction('FOLD', false, true);
                onAction('FOLD');
              }}
              className="min-h-[44px] min-w-[52px] rounded-xl border border-[#E8B4B4]/30 bg-gradient-to-b from-[#8E2430]/90 to-[#5C141C]/90 px-2 text-[13px] font-extrabold text-white"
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
                className="min-h-[44px] min-w-[52px] rounded-xl border border-[#9BE7C4]/30 bg-gradient-to-b from-[#1F8A58]/90 to-[#0E5A38]/90 px-2 text-[13px] font-extrabold text-white"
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
                className="min-h-[44px] min-w-[52px] rounded-xl border border-[#9BE7C4]/30 bg-gradient-to-b from-[#1F8A58]/90 to-[#0E5A38]/90 px-2 text-[13px] font-extrabold text-white"
              >
                콜 {valid.callAmount.toLocaleString()}
              </button>
            )}
            {valid.canRaise ? (
              <button
                type="button"
                data-action="raise"
                onClick={() => setRaiseOpen((open) => nextRaiseDrawer(open, 'raise'))}
                className="min-h-[44px] min-w-[52px] rounded-xl bg-gradient-to-b from-[#F0D78C] to-[#C9A227] px-2 text-[13px] font-extrabold text-[#09120E]"
              >
                {valid.isBet ? '벳' : '레이즈'}
              </button>
            ) : (
              <button type="button" disabled className="min-h-[44px] rounded-xl bg-white/10 px-2 text-sm font-bold text-white/35">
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
              className="min-h-[44px] min-w-[52px] rounded-xl bg-gradient-to-b from-[#F43F5E]/95 to-[#BE123C]/95 px-2 text-[13px] font-extrabold text-white"
            >
              올인
            </button>
          </div>
        ) : (
          <div className={`rounded-full px-3 py-2 text-[12px] font-bold text-white/80 ${glass}`}>
            {snapshot.street === 'SHOWDOWN' ? '쇼다운' : '상대 차례'}
          </div>
        )}
        {showDebugFps && (
          <div className="text-right text-[10px] text-white/25">{fps > 0 ? `${Math.round(fps)} FPS` : ''}</div>
        )}
      </div>
    </div>
  );
};
