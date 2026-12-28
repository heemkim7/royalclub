import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { ActionKind, Card, PublicSeatView } from '../../poker/types';
import type { HoldemSnapshot } from '../../games/snapshotTypes';
import { portraitForSeat } from '../../holdem3d/portraits';
import { mapServerSeatToVisual } from '../../holdem3d/seatMap';
import { heroHoleZ, layoutRoyalMirage, type LayoutBox } from '../../holdem25d/layout';
import { actionBadge, handStrengthPill, raisePresetAmount, turnStatusLabel, winnerBanner } from '../../holdem25d/copy';
import { pokerSound } from '../../utils/sound';
import { AudioControlButton } from '../AudioControls';
import { PlayingCard25 } from './PlayingCard25';
import '../../holdem25d/table25d.css';

interface RoyalMirageTableProps {
  snapshot: HoldemSnapshot;
  muted: boolean;
  holeRevealed: boolean;
  onToggleMuted: () => void;
  onAction: (action: ActionKind, amount?: number) => void;
  onLeave: () => void;
  onRebuy: () => void;
  onRevealCards: () => void;
}

function cardKey(card: Card): string {
  return `${card.rank}${card.suit}`;
}

function boxStyle(box: LayoutBox): React.CSSProperties {
  return { left: box.left, top: box.top, width: box.width, height: box.height };
}

function TurnRing({ remain, total }: { remain: number; total: number }) {
  const radius = 26;
  const circ = 2 * Math.PI * radius;
  const ratio = total > 0 ? Math.max(0, Math.min(1, remain / total)) : 0;
  const color = ratio > 0.45 ? '#34d399' : ratio > 0.2 ? '#f59e0b' : '#ef4444';
  return (
    <svg className="rm25-ring" viewBox="0 0 64 64" data-turn-ring="true" aria-hidden="true">
      <circle cx="32" cy="32" r={radius} fill="none" stroke="rgba(255,255,255,0.16)" strokeWidth="4" />
      <circle
        cx="32"
        cy="32"
        r={radius}
        fill="none"
        stroke={color}
        strokeWidth="4"
        strokeLinecap="round"
        strokeDasharray={`${circ * ratio} ${circ}`}
      />
    </svg>
  );
}

function ChipBet({ amount }: { amount: number }) {
  if (amount <= 0) return null;
  return (
    <div className="rm25-bet" data-bet-stack="true">
      <div className="rm25-chip-tower" aria-hidden="true">
        <i /><i /><i /><i />
      </div>
      <span className="rm25-bet-pill">{amount.toLocaleString()}</span>
    </div>
  );
}

export const RoyalMirageTable: React.FC<RoyalMirageTableProps> = ({
  snapshot,
  muted,
  holeRevealed,
  onToggleMuted,
  onAction,
  onLeave,
  onRebuy,
  onRevealCards,
}) => {
  const [viewport, setViewport] = useState({ w: window.innerWidth, h: window.innerHeight });
  const [peeking, setPeeking] = useState(false);
  const [remain, setRemain] = useState(0);
  const dealtRef = useRef(new Set<string>());
  const handRef = useRef(snapshot.handNumber);
  const dealIndexRef = useRef(0);
  const [dealDelays, setDealDelays] = useState<Record<string, number>>({});

  useEffect(() => {
    const update = () => setViewport({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);

  useEffect(() => {
    if (!snapshot.turnDeadline) {
      setRemain(0);
      return;
    }
    const tick = () => setRemain(Math.max(0, Math.ceil((snapshot.turnDeadline! - Date.now()) / 1000)));
    tick();
    const id = window.setInterval(tick, 200);
    return () => window.clearInterval(id);
  }, [snapshot.turnDeadline]);

  useEffect(() => {
    if (handRef.current !== snapshot.handNumber) {
      handRef.current = snapshot.handNumber;
      dealtRef.current = new Set();
      dealIndexRef.current = 0;
    }
    const fresh: Record<string, number> = {};
    const mark = (key: string) => {
      if (dealtRef.current.has(key)) return;
      dealtRef.current.add(key);
      fresh[key] = dealIndexRef.current * 90;
      dealIndexRef.current += 1;
      if (!muted) pokerSound.playCardDeal(dealIndexRef.current);
    };
    snapshot.seats.forEach((seat) => {
      if (!seat || seat.cardCount <= 0) return;
      mark(`${snapshot.handNumber}:hero-or-opp:${seat.playerId}:0`);
      mark(`${snapshot.handNumber}:hero-or-opp:${seat.playerId}:1`);
    });
    snapshot.communityCards.forEach((card, index) => {
      mark(`${snapshot.handNumber}:board:${index}:${card.rank}${card.suit}`);
    });
    if (Object.keys(fresh).length > 0) setDealDelays((prev) => ({ ...prev, ...fresh }));
  }, [snapshot, muted]);

  const opponents = useMemo(() => {
    const rows: Array<{ seat: PublicSeatView; visual: number }> = [];
    snapshot.seats.forEach((seat, index) => {
      if (!seat) return;
      const visual = mapServerSeatToVisual(index, snapshot.youSeatIndex, snapshot.seats.length);
      if (visual === 0) return;
      rows.push({ seat, visual });
    });
    return rows.sort((a, b) => a.visual - b.visual);
  }, [snapshot]);

  const layout = layoutRoyalMirage(viewport.w, viewport.h, opponents.length);
  const hero = snapshot.youSeatIndex >= 0 ? snapshot.seats[snapshot.youSeatIndex] : null;
  const revealed = holeRevealed || peeking || snapshot.street === 'SHOWDOWN';
  const showdown = snapshot.street === 'SHOWDOWN';
  const winningKeys = new Set((snapshot.winners[0]?.bestFive ?? []).map(cardKey));
  const heroTurn = Boolean(snapshot.validActions);
  const actor = snapshot.seats.find((seat) => seat?.isTurn) ?? null;
  const status = turnStatusLabel({ heroTurn, actorName: actor?.name ?? null });
  const hint = handStrengthPill(
    snapshot.yourHandHint,
    revealed,
    showdown || Boolean(hero?.folded),
  );
  const winner = snapshot.winners[0];
  const winnerSeat = winner ? snapshot.seats.find((seat) => seat && winner.winnerIds.includes(seat.playerId)) : null;
  const banner = winner && winnerSeat
    ? winnerBanner({
        hero: winnerSeat.playerId === snapshot.youPlayerId,
        name: winnerSeat.name,
        handNameKo: winner.handNameKo,
        amount: winner.amount,
      })
    : null;
  const valid = snapshot.validActions;
  const [raiseTo, setRaiseTo] = useState(valid?.minRaiseTo ?? snapshot.settings.bigBlind);

  useEffect(() => {
    if (valid?.minRaiseTo) setRaiseTo(valid.minRaiseTo);
  }, [valid?.minRaiseTo, snapshot.handNumber, snapshot.street]);

  const dealDelay = (key: string) => dealDelays[key] ?? -1;

  const scaleX = viewport.w / (layout.kind === 'mobile' ? 390 : 1280);
  const scaleY = viewport.h / (layout.kind === 'mobile' ? 844 : 720);
  const place = (box: LayoutBox): LayoutBox => ({
    ...box,
    left: Math.round(box.left * scaleX),
    top: Math.round(box.top * scaleY),
    width: Math.round(box.width * scaleX),
    height: Math.round(box.height * scaleY),
  });

  const commitRaise = (amount: number) => {
    if (!valid?.canRaise) return;
    const kind: ActionKind = amount >= valid.maxRaiseTo ? 'ALL_IN' : valid.isBet ? 'BET' : 'RAISE';
    pokerSound.playBettingAction(kind, amount >= snapshot.settings.bigBlind * 4, true);
    onAction(kind === 'ALL_IN' ? 'RAISE' : kind, amount);
  };

  return (
    <div className="rm25-root" data-royal-mirage="25d" data-layout={layout.kind} data-street={snapshot.street}>
      <div className="rm25-stage" aria-hidden="true">
        <div className="rm25-felt-wrap">
          <div className="rm25-rail" />
          <div className="rm25-felt">
            <div className="rm25-shoe" data-card-shoe="true" />
            <div className="rm25-felt-mark" hidden={Boolean(banner)}>
              ROYAL MIRAGE
              <div style={{ fontSize: 11, letterSpacing: '0.12em', marginTop: 4 }}>LAS VEGAS · HOLD'EM</div>
            </div>
          </div>
        </div>
      </div>

      <div className="rm25-topbar">
        <AudioControlButton muted={muted} onToggleMuted={onToggleMuted} tone="emerald" />
        <button type="button" data-exit-lobby="true" onClick={onLeave}>로비</button>
      </div>

      <div className="rm25-seat" data-seat="dealer" style={boxStyle(place(layout.dealer))}>
        <div className="rm25-portrait-wrap">
          <img className="rm25-portrait" src={portraitForSeat('Sophia', 0, true)} alt="" />
        </div>
        <div className="rm25-name">Sophia</div>
        <div className="rm25-badge raise">딜러</div>
      </div>

      {opponents.map((row, index) => {
        const slot = layout.opponents[index];
        if (!slot) return null;
        const badge = actionBadge(row.seat.lastAction);
        const showCards = showdown && row.seat.holeCards && row.seat.holeCards.length === 2 && !row.seat.folded;
        return (
          <div
            key={row.seat.playerId}
            className={`rm25-seat ${row.seat.isTurn ? 'is-turn' : ''}`}
            data-seat={row.seat.name}
            data-top-seat={index === 4 ? 'true' : 'false'}
            data-seat-turn={row.seat.isTurn ? 'true' : 'false'}
            style={boxStyle(place(slot))}
          >
            <div className="rm25-portrait-wrap">
              {row.seat.isTurn && <TurnRing remain={remain} total={snapshot.settings.turnTimeoutSec || 30} />}
              <img className="rm25-portrait" src={portraitForSeat(row.seat.name, row.visual)} alt="" />
            </div>
            <div className="rm25-name">{row.seat.name}</div>
            <div className="rm25-stack">{row.seat.chips.toLocaleString()}</div>
            {row.seat.isTurn && status && <div className="rm25-badge turn">{status}</div>}
            {!row.seat.isTurn && badge && <div className={`rm25-badge ${badge.tone}`}>{badge.label}</div>}
            {row.seat.isWinner && <div className="rm25-badge raise">승리!</div>}
            <div className="rm25-hole">
              {[0, 1].map((cardIndex) => {
                const card = showCards ? row.seat.holeCards?.[cardIndex] ?? null : null;
                const key = `${snapshot.handNumber}:hero-or-opp:${row.seat.playerId}:${cardIndex}`;
                return (
                  <PlayingCard25
                    key={key}
                    card={card}
                    faceUp={Boolean(card)}
                    dealDelayMs={dealDelay(key)}
                    winning={Boolean(card && winningKeys.has(cardKey(card)))}
                    dimmed={showdown && Boolean(card) && winningKeys.size > 0 && !winningKeys.has(cardKey(card!))}
                    mucked={row.seat.folded}
                  />
                );
              })}
            </div>
            <ChipBet amount={row.seat.betThisRound} />
          </div>
        );
      })}

      <div className="rm25-pot" data-pot="true" style={boxStyle(place(layout.pot))}>
        <div className="rm25-chip-tower" aria-hidden="true"><i /><i /><i /><i /></div>
        <div className="rm25-pot-pill">팟 {snapshot.totalPot.toLocaleString()}</div>
      </div>

      <div className="rm25-board" data-board="true" style={boxStyle(place(layout.board))}>
        <div className="rm25-board-row">
          {Array.from({ length: 5 }, (_, index) => {
            const card = snapshot.communityCards[index];
            if (!card) return <div key={`slot-${index}`} className="rm25-slot" />;
            const key = `${snapshot.handNumber}:board:${index}:${cardKey(card)}`;
            return (
              <PlayingCard25
                key={key}
                card={card}
                faceUp
                dealDelayMs={dealDelay(key)}
                winning={winningKeys.has(cardKey(card))}
                dimmed={showdown && winningKeys.size > 0 && !winningKeys.has(cardKey(card))}
              />
            );
          })}
        </div>
      </div>

      {hero && (
        <div className="rm25-hero rm25-seat" data-seat="hero" data-hero-cards="true" style={boxStyle(place(layout.hero))}>
          {hero.isTurn && status && <div className="rm25-badge turn">{status}</div>}
          <div
            className="rm25-hero-fan"
            onPointerDown={() => setPeeking(true)}
            onPointerUp={() => {
              setPeeking(false);
              onRevealCards();
            }}
          >
            {[0, 1].map((index) => {
              const card = hero.holeCards?.[index] ?? null;
              const key = `${snapshot.handNumber}:hero-or-opp:${hero.playerId}:${index}`;
              return (
                <PlayingCard25
                  key={key}
                  card={card}
                  faceUp={revealed && Boolean(card)}
                  zIndex={heroHoleZ(index === 0 ? 0 : 1)}
                  dealDelayMs={dealDelay(key)}
                  winning={Boolean(card && revealed && winningKeys.has(cardKey(card)))}
                  dimmed={showdown && revealed && Boolean(card) && winningKeys.size > 0 && !winningKeys.has(cardKey(card!))}
                  mucked={hero.folded}
                />
              );
            })}
          </div>
          <div className="rm25-hero-meta">
            {hint && <div className="rm25-hand-pill" data-hand-pill="true">{hint}</div>}
            <div className="rm25-stack">나 · {hero.chips.toLocaleString()}</div>
          </div>
          <ChipBet amount={hero.betThisRound} />
        </div>
      )}

      {banner && <div className="rm25-banner" data-winner-banner="true" style={boxStyle(place(layout.banner))}>{banner}</div>}

      <div
        className={`rm25-actions ${heroTurn ? 'is-hero-turn' : ''}`}
        data-action-bar="true"
        style={boxStyle(place(layout.actionBar))}
      >
        {valid ? (
          <>
            <div className="rm25-preset-row">
              {[
                { label: '1/3', fraction: 1 / 3 },
                { label: '1/2', fraction: 1 / 2 },
                { label: '팟', fraction: 1 },
              ].map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  disabled={!valid.canRaise}
                  onClick={() => commitRaise(raisePresetAmount({
                    pot: snapshot.totalPot,
                    currentBet: snapshot.currentBet,
                    fraction: preset.fraction,
                    minRaiseTo: valid.minRaiseTo,
                    maxRaiseTo: valid.maxRaiseTo,
                  }))}
                >
                  {preset.label}
                </button>
              ))}
              <button type="button" data-action="allin" onClick={() => { pokerSound.playBettingAction('ALL_IN', true, true); onAction('ALL_IN'); }}>올인</button>
            </div>
            {valid.canRaise && (
              <input
                className="rm25-slider"
                type="range"
                min={valid.minRaiseTo}
                max={valid.maxRaiseTo}
                value={Math.min(valid.maxRaiseTo, Math.max(valid.minRaiseTo, raiseTo))}
                onChange={(event) => setRaiseTo(Number(event.target.value))}
                aria-label="레이즈 금액"
              />
            )}
            <div className="rm25-action-row">
              <button type="button" className="rm25-fold" data-action="fold" onClick={() => { pokerSound.playBettingAction('FOLD', false, true); onAction('FOLD'); }}>폴드</button>
              {valid.canCheck ? (
                <button type="button" className="rm25-call" data-action="check" onClick={() => { pokerSound.playBettingAction('CHECK', false, true); onAction('CHECK'); }}>체크</button>
              ) : (
                <button type="button" className="rm25-call" data-action="call" onClick={() => { pokerSound.playBettingAction('CALL', false, true); onAction('CALL'); }}>콜 {valid.callAmount.toLocaleString()}</button>
              )}
              <button type="button" className="rm25-raise" data-action="raise" disabled={!valid.canRaise} onClick={() => commitRaise(raiseTo)}>
                {valid.isBet ? '벳' : '레이즈'}
              </button>
            </div>
          </>
        ) : (
          <div className="rm25-action-row">
            <button type="button" className="rm25-fold" disabled>폴드</button>
            <button type="button" className="rm25-call" disabled>체크/콜</button>
            <button type="button" className="rm25-raise" disabled>레이즈</button>
            <div className="rm25-hand-pill">{status ?? (showdown ? '쇼다운' : '상대 차례')}</div>
            {hero && hero.chips <= 0 && (
              <button type="button" className="rm25-call" onClick={onRebuy}>리바인</button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
