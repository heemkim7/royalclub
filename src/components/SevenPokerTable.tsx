import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Bot,
  MessageSquare,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Send,
  Settings,
  Sparkles,
  UserPlus,
  X,
} from 'lucide-react';
import type { SevenPokerPublicSeat, SevenPokerSnapshot } from '../games/snapshotTypes';
import type { ActionKind, SeatReaction } from '../poker/types';
import {
  detectDoubleTap,
  getDealerPuckAnchor,
  getDealerShoeOrigin,
  getPotClinkIntensity,
  getTableHeatLevel,
  maskSevenPokerHandHint,
  resolveOpponentTellKind,
  screenXToPan,
  shouldShowOpponentTell,
} from '../utils/casinoStageLogic';
import type { TapPoint } from '../utils/casinoStageLogic';
import {
  resolvePokerAllInCutin,
  resolvePokerShowdownCutin,
} from '../utils/dramaticTriggers';
import type { DramaticCutinEvent } from '../utils/dramaticTriggers';
import { FxToggleButton, useFxLevel } from '../utils/fxSettings';
import { pokerSound } from '../utils/sound';
import {
  AnimatedChipCount,
  ChipTrickStack,
  GestureTipBadge,
  GestureToast,
  ImpactFlashOverlay,
  LoungeAudioToggle,
  OpponentTellIndicator,
  ShowdownSpotlightOverlay,
  TableHeatRailGlow,
  TableRippleLayer,
} from './CasinoAtmosphere';
import type { TableRippleItem } from './CasinoAtmosphere';
import { AudioControlButton } from './AudioControls';
import { ChipStack, PotChipPile } from './ChipStack';
import { DramaticOverlay } from './DramaticOverlay';
import {
  DealerPuck,
  DealerShoe,
  PhysicalFeltLayers,
  SeatChipTower,
  TurnSpotlight,
} from './PhysicalTable';
import { PlayingCard } from './PlayingCard';
import { SideRankingsPanel } from './SideRankingsPanel';
import { TableMotionLayer, getOvalSeatAnchor } from './TableMotionLayer';
import type { FlightItem } from './TableMotionLayer';
import { BetAmountInput } from './BetAmountInput';
import { FlipCard3D, ImpactBurst, SqueezePlayingCard } from './TactileEffects';
import { TableHeaderExit } from './TableHeaderExit';
import {
  DealerTipButton,
  FoldMuckLayer,
  MoneyRainCanvas,
  OnFireAura,
  RiffleShuffleOverlay,
  ThrowFlightLayer,
  ThrowTargetButton,
} from './TablePlayFx';
import {
  useBigHandFinisher,
  useDealerTipOffer,
  useFoldMuck,
  useIncomingThrows,
  usePrefersReducedMotion,
  useRiffleShuffle,
  useWinStreaks,
} from '../hooks/useTableCosmetics';
import { isHandActivelyInProgress } from '../utils/tableUxLogic';

interface SevenPokerTableProps {
  snapshot: SevenPokerSnapshot;
  reactions: Record<number, SeatReaction>;
  fourColor: boolean;
  muted: boolean;
  onToggleMuted: () => void;
  onOpenRankings: () => void;
  onOpenSettings: () => void;
  onAction: (action: ActionKind, amount?: number) => void;
  onChoiceSubmit: (discardIndex: number, openIndex: number) => void;
  onSitDown: (seatIndex: number) => void;
  onAddBot: (seatIndex?: number) => void;
  onRemoveBot: (seatIndex: number) => void;
  onStartGame: () => void;
  onNextHand: () => void;
  onRebuy: () => void;
  onSendChat: (text: string) => void;
  onSendReaction: (text: string) => void;
  onLeaveRoom: () => void;
  lastThrow?: {
    id: string;
    playerId: string;
    fromSeatIndex: number;
    targetSeatIndex: number;
    propId: import('../utils/tableUxLogic').ThrowPropId;
    timestamp: number;
  } | null;
  onThrowProp?: (targetSeatIndex: number, propId: import('../utils/tableUxLogic').ThrowPropId) => void;
}

const FIVE_SEAT_PLACEMENTS = [
  { posClass: 'left-1/2 -translate-x-1/2 -bottom-5 sm:-bottom-5 short:bottom-0', betOffsetClass: '-top-12 short:-top-9 left-1/2 -translate-x-1/2' },
  { posClass: 'left-0 sm:left-3 bottom-[33%] sm:bottom-[24%] short:left-1 short:bottom-[14%]', betOffsetClass: '-top-7 left-2 sm:left-full sm:ml-2' },
  { posClass: 'left-0 sm:left-[18%] -top-5 sm:-top-5 short:left-[16%] short:top-0', betOffsetClass: '-bottom-9 short:-bottom-7 left-1/2 -translate-x-1/2' },
  { posClass: 'right-0 sm:right-[18%] -top-5 sm:-top-5 short:right-[16%] short:top-0', betOffsetClass: '-bottom-9 short:-bottom-7 left-1/2 -translate-x-1/2' },
  { posClass: 'right-0 sm:right-3 bottom-[33%] sm:bottom-[24%] short:right-1 short:bottom-[14%]', betOffsetClass: '-top-7 right-2 sm:right-full sm:mr-2' },
];

const PHASE_LABELS: Record<string, string> = {
  WAITING: '대기 중',
  CHOICE: '초이스 (4장 중 1버림·1오픈)',
  BET_3: '3구 베팅',
  BET_4: '4구 오픈 베팅',
  BET_5: '5구 오픈 베팅',
  BET_6: '6구 오픈 베팅',
  BET_7: '7구 히든 마지막 베팅',
  SHOWDOWN: '쇼다운',
};

const QUICK_REACTIONS = ['👏 나이스!', '🔥 하프!', '😎 풀승부', '😅 아쉽다'];

export const SevenPokerTable: React.FC<SevenPokerTableProps> = ({
  snapshot,
  reactions,
  fourColor,
  muted,
  onToggleMuted,
  onOpenRankings,
  onOpenSettings,
  onAction,
  onChoiceSubmit,
  onSitDown,
  onAddBot,
  onRemoveBot,
  onStartGame,
  onNextHand,
  onRebuy,
  onSendChat,
  onSendReaction,
  onLeaveRoom,
  lastThrow = null,
  onThrowProp,
}) => {
  const [discardIdx, setDiscardIdx] = useState<number | null>(null);
  const [openIdx, setOpenIdx] = useState<number | null>(null);
  const [raiseAmount, setRaiseAmount] = useState(snapshot.ante * 2);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<'chat' | 'log'>('chat');
  const [chatText, setChatText] = useState('');
  const [nowMs, setNowMs] = useState(Date.now());
  const [tableThud, setTableThud] = useState(false);
  const [centerBurst, setCenterBurst] = useState<{
    key: number;
    label?: string;
    tone: 'gold' | 'emerald' | 'crimson' | 'orange';
    heavy?: boolean;
  } | null>(null);

  const { fxLevel } = useFxLevel();
  const [cutinEvent, setCutinEvent] = useState<DramaticCutinEvent | null>(null);
  const [shakeActive, setShakeActive] = useState(false);
  const [flights, setFlights] = useState<FlightItem[]>([]);
  const [seventhRevealed, setSeventhRevealed] = useState(false);
  const [spotlightActive, setSpotlightActive] = useState(false);
  const [flashState, setFlashState] = useState<{ key: number; tone: 'gold' | 'crimson' | 'white' }>({ key: 0, tone: 'gold' });
  const [ripples, setRipples] = useState<TableRippleItem[]>([]);
  const [gestureToast, setGestureToast] = useState<{ key: number; text: string } | null>(null);
  const [turnStartedAtMs, setTurnStartedAtMs] = useState<number>(Date.now());

  const prevSnapRef = useRef<SevenPokerSnapshot | null>(null);
  const lastClickRef = useRef<{ hand: number; time: number } | null>(null);
  const prevTurnActiveRef = useRef(false);
  const lastActionSeqRef = useRef(-1);
  const lastTurnIndexRef = useRef<number | null>(null);
  const thudTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const shakeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const spotlightTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const slowrollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flightTimersRef = useRef<number[]>([]);
  const lastTapRef = useRef<TapPoint | null>(null);
  const burstSeqRef = useRef(0);
  const cutinSeqRef = useRef(0);
  const flightSeqRef = useRef(0);
  const rippleSeqRef = useRef(0);
  const toastSeqRef = useRef(0);

  const spawnRippleAndToast = useCallback((clientX: number, clientY: number, rect: DOMRect, text: string) => {
    rippleSeqRef.current += 1;
    const rid = rippleSeqRef.current;
    const xPct = Math.max(8, Math.min(92, ((clientX - rect.left) / Math.max(1, rect.width)) * 100));
    const yPct = Math.max(8, Math.min(92, ((clientY - rect.top) / Math.max(1, rect.height)) * 100));
    setRipples((prev) => [...prev.slice(-4), { id: rid, xPct, yPct }]);
    const rtid = window.setTimeout(() => setRipples((prev) => prev.filter((r) => r.id !== rid)), 520);
    flightTimersRef.current.push(rtid);

    toastSeqRef.current += 1;
    const tid = toastSeqRef.current;
    setGestureToast({ key: tid, text });
    const gtid = window.setTimeout(() => setGestureToast((c) => (c && c.key === tid ? null : c)), 1150);
    flightTimersRef.current.push(gtid);
  }, []);

  const triggerSpotlight = useCallback((durationMs = 1500, withHeartbeat = true) => {
    if (fxLevel !== 'high') return;
    setSpotlightActive(true);
    if (withHeartbeat) pokerSound.playHeartbeatSuspense(2);
    if (spotlightTimerRef.current) clearTimeout(spotlightTimerRef.current);
    spotlightTimerRef.current = setTimeout(() => setSpotlightActive(false), durationMs);
  }, [fxLevel]);

  const enqueueFlights = useCallback(
    (items: Omit<FlightItem, 'id'>[], ttlMs = 820) => {
      if (fxLevel === 'off' || items.length === 0) return;
      const stamped = items.map((it) => {
        flightSeqRef.current += 1;
        return { ...it, id: `sp-fl-${flightSeqRef.current}` };
      });
      setFlights((prev) => [...prev.slice(-18), ...stamped]);
      const idSet = new Set(stamped.map((s) => s.id));
      const tid = window.setTimeout(() => {
        setFlights((prev) => prev.filter((f) => !idSet.has(f.id)));
      }, ttlMs);
      flightTimersRef.current.push(tid);
    },
    [fxLevel]
  );

  const fireCutin = useCallback(
    (ev: DramaticCutinEvent | null) => {
      if (!ev || fxLevel === 'off') return;
      setCutinEvent(ev);
      if (ev.shake && fxLevel === 'high') {
        pokerSound.playClimaxDrop(ev.theme);
        setFlashState((prev) => ({
          key: prev.key + 1,
          tone: ev.theme === 'crimson' ? 'crimson' : 'gold',
        }));
        setShakeActive(false);
        if (shakeTimerRef.current) clearTimeout(shakeTimerRef.current);
        requestAnimationFrame(() => {
          setShakeActive(true);
          shakeTimerRef.current = setTimeout(() => setShakeActive(false), 380);
        });
      }
    },
    [fxLevel]
  );

  const triggerImpact = useCallback(
    (label: string | undefined, tone: 'gold' | 'emerald' | 'crimson' | 'orange', heavy = false) => {
      if (fxLevel === 'off') return;
      burstSeqRef.current += 1;
      setCenterBurst({ key: burstSeqRef.current, label, tone, heavy });
      setTableThud(false);
      if (thudTimerRef.current) clearTimeout(thudTimerRef.current);
      requestAnimationFrame(() => {
        setTableThud(true);
        thudTimerRef.current = setTimeout(() => setTableThud(false), 210);
      });
    },
    [fxLevel]
  );

  useEffect(() => {
    return () => {
      if (thudTimerRef.current) clearTimeout(thudTimerRef.current);
      if (shakeTimerRef.current) clearTimeout(shakeTimerRef.current);
      if (spotlightTimerRef.current) clearTimeout(spotlightTimerRef.current);
      if (slowrollTimerRef.current) clearTimeout(slowrollTimerRef.current);
      for (const t of flightTimersRef.current) window.clearTimeout(t);
    };
  }, []);

  useEffect(() => {
    setSeventhRevealed(false);
  }, [snapshot.handNumber]);

  useEffect(() => {
    setTurnStartedAtMs(Date.now());
  }, [snapshot.currentTurnIndex, snapshot.handNumber, snapshot.phase]);

  useEffect(() => {
    if (snapshot.currentTurnIndex < 0 || snapshot.validActions || snapshot.paused) return;
    const t = setInterval(() => setNowMs(Date.now()), 500);
    return () => clearInterval(t);
  }, [snapshot.currentTurnIndex, snapshot.validActions, snapshot.paused]);

  const isHost = snapshot.hostId === snapshot.youPlayerId;
  const maxSeats = snapshot.maxSeats;
  const anchorSeatIndex = snapshot.youSeatIndex >= 0 ? snapshot.youSeatIndex : 0;
  const heroSeat = snapshot.youSeatIndex >= 0 ? snapshot.seats[snapshot.youSeatIndex] : null;
  const hasEmptySeat = snapshot.seats.some((s) => s === null);
  const playableCount = snapshot.seats.filter((s) => s && s.chips > 0).length;
  const valid = snapshot.validActions;
  const reducedMotion = usePrefersReducedMotion();
  const fxEnabled = fxLevel !== 'off' && !reducedMotion;
  const shuffleActive = useRiffleShuffle(snapshot.handNumber, fxEnabled);
  const seatAnchor = useCallback(
    (seatIndex: number) => getOvalSeatAnchor((seatIndex - anchorSeatIndex + maxSeats) % maxSeats, maxSeats),
    [anchorSeatIndex, maxSeats]
  );
  const muckFlights = useFoldMuck(snapshot.seats, seatAnchor, 'card', fxEnabled);
  const winnerIds = snapshot.winners.flatMap((w) => w.winnerIds);
  const participantIds = snapshot.seats.filter((s): s is NonNullable<typeof s> => Boolean(s)).map((s) => s.playerId);
  const streaks = useWinStreaks(snapshot.handNumber, snapshot.phase === 'SHOWDOWN', winnerIds, participantIds);
  const heroWon = snapshot.phase === 'SHOWDOWN' && winnerIds.includes(snapshot.youPlayerId);
  const tipVisible = useDealerTipOffer(heroWon, snapshot.handNumber);
  const moneyRainKey = useBigHandFinisher(
    snapshot.phase === 'SHOWDOWN' ? snapshot.handNumber : null,
    snapshot.winners[0]?.handNameKo,
    { allInComeback: snapshot.phase === 'SHOWDOWN' && snapshot.seats.some((s) => s && s.allIn) && heroWon }
  );
  const { throws, shakenSeat } = useIncomingThrows(lastThrow);

  useEffect(() => {
    setDiscardIdx(null);
    setOpenIdx(null);
  }, [snapshot.handNumber, snapshot.phase]);

  useEffect(() => {
    if (snapshot.validActions) setRaiseAmount(snapshot.validActions.minRaiseTo);
  }, [snapshot.validActions?.minRaiseTo, snapshot.phase, snapshot.handNumber]);

  useEffect(() => {
    if (!snapshot.turnDeadline || snapshot.paused) return;
    const t = setInterval(() => setNowMs(Date.now()), 120);
    return () => clearInterval(t);
  }, [snapshot.turnDeadline, snapshot.paused]);

  const turnProgress = useMemo(() => {
    if (!snapshot.turnDeadline || snapshot.turnTimeoutSec <= 0) return 1;
    return Math.min(1, Math.max(0, (snapshot.turnDeadline - nowMs) / (snapshot.turnTimeoutSec * 1000)));
  }, [snapshot.turnDeadline, snapshot.turnTimeoutSec, nowMs]);

  useEffect(() => {
    const prev = prevSnapRef.current;
    prevSnapRef.current = snapshot;
    if (!prev) {
      lastActionSeqRef.current = snapshot.lastActionEvent?.seq ?? -1;
      lastTurnIndexRef.current = snapshot.currentTurnIndex;
      if (snapshot.handNumber >= 1 && snapshot.phase !== 'WAITING') {
        pokerSound.playCardDeal(0);
        pokerSound.playCardDeal(1);
        if (snapshot.validActions) {
          pokerSound.playTurnAlert();
        }
      }
      return;
    }

    if (snapshot.handNumber > prev.handNumber) {
      pokerSound.playCardDeal(0);
      pokerSound.playCardDeal(1);
      pokerSound.playChipSweep();
      const dealItems: Omit<FlightItem, 'id'>[] = [];
      let delay = 0;
      for (let v = 0; v < maxSeats; v++) {
        const aIdx = (anchorSeatIndex + v) % maxSeats;
        const s = snapshot.seats[aIdx];
        if (!s || s.folded) continue;
        const dst = getOvalSeatAnchor(v, maxSeats);
        const shoe = getDealerShoeOrigin('playing');
        dealItems.push({ kind: 'card', fromX: shoe.x, fromY: shoe.y, toX: dst.x, toY: dst.y, delayMs: delay, durationMs: 380 });
        delay += 60;
      }
      enqueueFlights(dealItems, delay + 460);
    } else if (snapshot.phase !== prev.phase && snapshot.phase !== 'SHOWDOWN') {
      pokerSound.playCardFlip(0);
      if (snapshot.phase === 'BET_4' || snapshot.phase === 'BET_5' || snapshot.phase === 'BET_6') {
        const guLabel = snapshot.phase.replace('BET_', '') + '구 오픈!';
        triggerImpact(guLabel, 'gold', false);
      } else if (snapshot.phase === 'BET_7') {
        triggerImpact('7구 히든!', 'orange', false);
        triggerSpotlight(1200, false);
      }
      if (prev.seats.some((s) => (s?.betThisRound ?? 0) > 0)) pokerSound.playChipSweep();
    }

    const ev = snapshot.lastActionEvent;
    if (ev && ev.seq > lastActionSeqRef.current) {
      lastActionSeqRef.current = ev.seq;
      const actorSeatIdx = snapshot.seats.findIndex((s) => s?.playerId === ev.playerId);
      const actorName = actorSeatIdx >= 0 ? (snapshot.seats[actorSeatIdx]?.name ?? '') : '';
      const visIdx = actorSeatIdx >= 0 ? (actorSeatIdx - anchorSeatIndex + maxSeats) % maxSeats : 0;
      const src = actorSeatIdx >= 0 ? getOvalSeatAnchor(visIdx, maxSeats) : { x: 50, y: 50 };
      const pan = screenXToPan(src.x);

      if (ev.action === 'ALL_IN') {
        triggerImpact('올인!', 'crimson', true);
        triggerSpotlight(1400, true);
        cutinSeqRef.current += 1;
        fireCutin(resolvePokerAllInCutin(actorName || '플레이어', ev.amount, `sp-ai-${cutinSeqRef.current}`));
      }
      if (
        actorSeatIdx >= 0 &&
        (ev.action === 'BET' || ev.action === 'CALL' || ev.action === 'RAISE' || ev.action === 'ALL_IN')
      ) {
        const count = ev.action === 'ALL_IN' ? 6 : 2;
        const chipFlights: Omit<FlightItem, 'id'>[] = [];
        for (let c = 0; c < count; c++) {
          chipFlights.push({
            kind: 'chip',
            fromX: src.x + (c - count / 2) * 1.4,
            fromY: src.y,
            toX: 50 + (c - count / 2) * 1.6,
            toY: 44 + (c % 2) * 1.5,
            delayMs: c * 38,
            durationMs: 380,
            color: ev.action === 'ALL_IN' ? '#E11D48' : ev.action === 'RAISE' ? '#F59E0B' : '#D4AF37',
          });
        }
        enqueueFlights(chipFlights, 680);
        const clink = getPotClinkIntensity(ev.amount || snapshot.ante, snapshot.ante);
        pokerSound.playLayeredPotChips(
          ev.action === 'ALL_IN' ? 7 : clink.count,
          ev.action === 'ALL_IN' || clink.heavy,
          pan
        );
        if (ev.action === 'RAISE' || ev.action === 'BET' || ev.action === 'ALL_IN') {
          const heat = getTableHeatLevel(
            snapshot.totalPot,
            snapshot.ante,
            snapshot.phase === 'BET_6' || snapshot.phase === 'BET_7',
            snapshot.seats.filter((s) => s && (s.lastAction === 'RAISE' || s.lastAction === 'BET' || s.lastAction === 'ALL_IN')).length
          );
          pokerSound.playEscalatingRaise(ev.action === 'ALL_IN' ? 3 : heat, pan);
        }
      }
      const isHero = ev.playerId === snapshot.youPlayerId;
      const recentHeroClick =
        isHero &&
        lastClickRef.current &&
        lastClickRef.current.hand === snapshot.handNumber &&
        Date.now() - lastClickRef.current.time < 900;
      if (!recentHeroClick) {
        pokerSound.playBettingAction(ev.action, ev.amount >= snapshot.ante * 4, false, pan);
      }
    }

    const inBetting = snapshot.phase !== 'WAITING' && snapshot.phase !== 'SHOWDOWN' && snapshot.phase !== 'CHOICE';
    if (inBetting && snapshot.currentTurnIndex !== lastTurnIndexRef.current) {
      lastTurnIndexRef.current = snapshot.currentTurnIndex;
      if (!snapshot.validActions && snapshot.currentTurnIndex >= 0) {
        pokerSound.playTurnPass();
      }
    } else if (!inBetting) {
      lastTurnIndexRef.current = snapshot.currentTurnIndex;
    }

    if (snapshot.phase === 'SHOWDOWN' && prev.phase !== 'SHOWDOWN') {
      if (!snapshot.wonByFold) {
        triggerSpotlight(1650, true);
        pokerSound.playCardFlip(0, -0.25);
        pokerSound.playCardFlip(1, 0.25);
      }
      triggerImpact(snapshot.wonByFold ? '승리!' : '쇼다운!', 'emerald', !snapshot.wonByFold);
      const won = snapshot.winners.some((w) => w.winnerIds.includes(snapshot.youPlayerId));
      if (won) pokerSound.playWinFanfare();
      else if (snapshot.winners.length > 0) pokerSound.playChipSweep();

      const sweepItems: Omit<FlightItem, 'id'>[] = [];
      let primaryWinPan = 0;
      snapshot.winners.forEach((w) => {
        w.winnerIds.forEach((wid) => {
          const wSeatIdx = snapshot.seats.findIndex((s) => s?.playerId === wid);
          if (wSeatIdx < 0) return;
          const visIdx = (wSeatIdx - anchorSeatIndex + maxSeats) % maxSeats;
          const dst = getOvalSeatAnchor(visIdx, maxSeats);
          primaryWinPan = screenXToPan(dst.x);
          for (let k = 0; k < 6; k++) {
            sweepItems.push({
              kind: 'chip',
              fromX: 50 + (k - 2.5) * 1.4,
              fromY: 44,
              toX: dst.x,
              toY: dst.y,
              delayMs: 130 + k * 60,
              durationMs: 530,
              color: k % 2 === 0 ? '#F5C451' : '#10B981',
            });
          }
        });
      });
      enqueueFlights(sweepItems, 1140);
      const clink = getPotClinkIntensity(snapshot.totalPot, snapshot.ante);
      pokerSound.playLayeredPotChips(clink.count, clink.heavy, primaryWinPan);

      const primaryWinner = snapshot.winners[0];
      if (primaryWinner && !snapshot.wonByFold) {
        const winnerSeat = snapshot.seats.find((s) => primaryWinner.winnerIds.includes(s?.playerId ?? ''));
        cutinSeqRef.current += 1;
        const cutin = resolvePokerShowdownCutin({
          id: `sp-sd-${cutinSeqRef.current}`,
          wonByFold: snapshot.wonByFold,
          winnerName: winnerSeat?.name ?? '',
          winnerHandNameKo: primaryWinner.handNameKo,
          heroWon: won,
        });
        if (cutin) {
          if (slowrollTimerRef.current) clearTimeout(slowrollTimerRef.current);
          const delayMs = fxLevel === 'off' ? 0 : 450;
          slowrollTimerRef.current = setTimeout(() => fireCutin(cutin), delayMs);
        }
      }
    }
  }, [snapshot, triggerImpact, triggerSpotlight, fireCutin, enqueueFlights, anchorSeatIndex, maxSeats, fxLevel]);

  useEffect(() => {
    const isTurnNow = Boolean(snapshot.validActions);
    if (isTurnNow && !prevTurnActiveRef.current) {
      pokerSound.playTurnAlert();
    }
    prevTurnActiveRef.current = isTurnNow;
  }, [snapshot.validActions]);

  const handleBetAction = useCallback(
    (action: ActionKind, amount?: number) => {
      pokerSound.unlock();
      lastClickRef.current = { hand: snapshot.handNumber, time: Date.now() };
      const effectiveAction: ActionKind =
        action === 'ALL_IN' || (amount && amount >= (snapshot.validActions?.maxRaiseTo ?? Infinity))
          ? 'ALL_IN'
          : action;
      pokerSound.playBettingAction(effectiveAction, (amount ?? 0) >= snapshot.ante * 4, true);
      onAction(action, amount);
    },
    [onAction, snapshot.handNumber, snapshot.ante, snapshot.validActions?.maxRaiseTo]
  );

  const winAmountByPlayer = useMemo(() => {
    const map: Record<string, number> = {};
    if (snapshot.phase === 'SHOWDOWN') {
      for (const w of snapshot.winners) {
        const share = Math.round(w.amount / Math.max(1, w.winnerIds.length));
        for (const id of w.winnerIds) map[id] = (map[id] ?? 0) + share;
      }
    }
    return map;
  }, [snapshot.phase, snapshot.winners]);

  const potBasis = Math.max(snapshot.ante * 2, snapshot.totalPot);
  const canHeroChoice = snapshot.phase === 'CHOICE' && heroSeat && !heroSeat.folded && !heroSeat.choiceDone && heroSeat.cards.length === 4;

  const handleChoiceCardClick = (idx: number) => {
    pokerSound.unlock();
    pokerSound.playCardFlip();
    if (discardIdx === idx) {
      setDiscardIdx(null);
      return;
    }
    if (openIdx === idx) {
      setOpenIdx(null);
      return;
    }
    if (discardIdx === null) {
      setDiscardIdx(idx);
    } else if (openIdx === null) {
      setOpenIdx(idx);
    } else {
      setOpenIdx(idx);
    }
  };

  const hasSeventhHiddenCard =
    snapshot.phase === 'BET_7' &&
    Boolean(heroSeat && !heroSeat.folded && heroSeat.cards.length > 0 && !heroSeat.cards[heroSeat.cards.length - 1]?.faceUp);
  const maskedHandHint = maskSevenPokerHandHint(
    snapshot.yourHandHint,
    hasSeventhHiddenCard && !seventhRevealed,
    snapshot.phase === 'SHOWDOWN' || Boolean(heroSeat?.folded)
  );

  const handleFeltPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, input, textarea, [data-squeeze-card="true"]')) return;
    const now = Date.now();
    if (detectDoubleTap(lastTapRef.current, e.clientX, e.clientY, now)) {
      lastTapRef.current = null;
      if (valid?.canCheck) {
        const rect = e.currentTarget.getBoundingClientRect();
        pokerSound.unlock();
        pokerSound.playTableKnock(0);
        spawnRippleAndToast(e.clientX, e.clientY, rect, '톡톡 · 체크!');
        handleBetAction('CHECK');
      }
      return;
    }
    lastTapRef.current = { x: e.clientX, y: e.clientY, timeMs: now };
  };

  return (
    <div className={`relative flex h-[100dvh] w-full flex-col overflow-hidden bg-[#060E0B] text-[#F5F2EB] ${shakeActive ? 'animate-screen-shake' : ''}`}>
      <DramaticOverlay event={cutinEvent} onComplete={() => setCutinEvent(null)} />
      <ShowdownSpotlightOverlay active={spotlightActive} />
      <ImpactFlashOverlay flashKey={flashState.key} tone={flashState.tone} />
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(14,56,42,0.28)_0%,rgba(6,14,11,0.96)_78%)]" />

      {/* Top HUD */}
      <header className="relative z-30 flex items-center justify-between gap-2 border-b border-white/10 bg-[#08120E]/95 px-3 py-2 sm:px-5 short:py-1 short:px-2.5">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
          <span className="rounded bg-[#0284C7]/25 border border-[#38BDF8]/40 px-2 py-0.5 text-[11px] font-bold text-[#7DD3FC] whitespace-nowrap">
            세븐포커
          </span>
          <span className="font-semibold text-xs sm:text-sm text-[#F5E0A3] truncate">{snapshot.roomName}</span>
          <div className="hidden md:flex items-center gap-2 text-xs text-[#9AA8A0] whitespace-nowrap tabular-nums shrink-0">
            <span>앤티 {snapshot.ante.toLocaleString()}</span>
            <span>·</span>
            <span>핸드 #{snapshot.handNumber}</span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {isHost && hasEmptySeat && (
            <button
              type="button"
              onClick={() => onAddBot()}
              className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/35 bg-[#0D241A] px-2.5 py-1.5 short:py-1 short:px-2 text-xs font-semibold text-emerald-200 hover:bg-[#133325] whitespace-nowrap"
            >
              <Bot className="h-3.5 w-3.5 text-emerald-400" />
              <span className="hidden sm:inline">+ AI</span>
            </button>
          )}
          <button
            type="button"
            onClick={onOpenRankings}
            className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-[#0E1B16] px-2.5 py-1.5 short:py-1 short:px-2 text-xs font-medium text-[#D4DDD8] hover:bg-white/10 whitespace-nowrap"
          >
            <BookOpen className="h-3.5 w-3.5 text-[#D4AF37]" />
            <span className="hidden sm:inline">족보</span>
          </button>
          <FxToggleButton tone="emerald" />
          <LoungeAudioToggle muted={muted} tone="emerald" />
          <AudioControlButton muted={muted} onToggleMuted={onToggleMuted} tone="emerald" />
          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="테이블 설정"
            className="rounded-lg border border-white/15 bg-[#0E1B16] p-1.5 short:p-1 text-[#D4DDD8] hover:bg-white/10"
          >
            <Settings className="h-4 w-4" />
          </button>
          <TableHeaderExit
            onLeave={onLeaveRoom}
            seated={snapshot.youSeatIndex >= 0}
            handInProgress={isHandActivelyInProgress('seven_poker', snapshot.phase)}
            tone="emerald"
          />
        </div>
      </header>

      {/* Main Felt + Persistent Side Hand Rankings */}
      <div className="relative z-10 flex flex-1 min-h-0 overflow-hidden">
        <main className="relative flex flex-1 items-center justify-center px-3 py-8 sm:px-8 lg:px-6 xl:px-10 sm:py-10 short:py-1 short:px-3 min-h-0 min-w-0">
        <div className="relative w-full max-w-[980px] h-full max-h-[500px] sm:max-h-[520px] short:max-h-full">
          <TableMotionLayer flights={flights} />
          <RiffleShuffleOverlay active={shuffleActive} />
          <FoldMuckLayer flights={muckFlights} />
          <ThrowFlightLayer throws={throws} getAnchor={seatAnchor} />
          <MoneyRainCanvas burstKey={moneyRainKey} />
          <DealerShoe variant="playing" className="left-1/2 top-0 -translate-x-1/2 sm:top-1" />
          <DealerTipButton visible={tipVisible} />
          <GestureTipBadge text="팁: 빈 테이블 두 번 탭 = 체크" />
          <div className="casino-leather-rail absolute inset-4 sm:inset-6 short:inset-y-2 short:inset-x-6 rounded-[180px] sm:rounded-[260px] p-3 sm:p-4 short:p-2 border border-[#5A3828]/60">
            <TableHeatRailGlow
              heatLevel={getTableHeatLevel(
                snapshot.totalPot,
                snapshot.ante,
                snapshot.phase === 'BET_6' || snapshot.phase === 'BET_7' || snapshot.phase === 'SHOWDOWN',
                snapshot.seats.filter((s) => s && (s.lastAction === 'RAISE' || s.lastAction === 'BET' || s.lastAction === 'ALL_IN')).length
              )}
            />
            <div
              onPointerUp={handleFeltPointerUp}
              className={`relative h-full w-full overflow-hidden rounded-[160px] sm:rounded-[240px] border-2 border-[#D4AF37]/40 bg-[#0D4A30] ${
                spotlightActive && fxLevel === 'high' ? 'felt-spotlight-zoom' : ''
              }`}
            >
              <TableRippleLayer ripples={ripples} />
              <GestureToast message={gestureToast?.text ?? null} toastKey={gestureToast?.key ?? 0} />
              <img
                src="/src/assets/images/vegas_poker_felt_1796958819831.jpg"
                alt="라스베가스 세븐포커 펠트"
                referrerPolicy="no-referrer"
                className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-90"
              />
              <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_center,transparent_40%,rgba(4,20,13,0.6)_100%)]" />
              <PhysicalFeltLayers variant="emerald" />
              {(() => {
                const turnIdx = snapshot.currentTurnIndex;
                const turnVis = turnIdx >= 0 ? (turnIdx - anchorSeatIndex + maxSeats) % maxSeats : -1;
                const turnPos = turnVis >= 0 ? getOvalSeatAnchor(turnVis, maxSeats) : { x: 50, y: 50 };
                const dealerIdx = snapshot.seats.findIndex((s) => Boolean(s?.isBoss));
                const dealerVis = dealerIdx >= 0 ? (dealerIdx - anchorSeatIndex + maxSeats) % maxSeats : -1;
                const dealerPos = dealerVis >= 0 ? getOvalSeatAnchor(dealerVis, maxSeats) : { x: 50, y: 18 };
                const puckPos = getDealerPuckAnchor(dealerPos.x, dealerPos.y);
                return (
                  <>
                    <TurnSpotlight xPct={turnPos.x} yPct={turnPos.y} active={turnVis >= 0 && snapshot.phase !== 'WAITING'} />
                    <DealerPuck xPct={puckPos.x} yPct={puckPos.y} visible={dealerVis >= 0 && snapshot.phase !== 'WAITING'} />
                  </>
                );
              })()}

              {/* Center Info / Choice Overlay */}
              <div className={`relative flex h-full w-full flex-col items-center justify-center px-4 ${tableThud ? 'animate-table-thud' : ''}`}>
                {centerBurst && (
                  <ImpactBurst
                    burstKey={centerBurst.key}
                    label={centerBurst.label}
                    tone={centerBurst.tone}
                    heavy={centerBurst.heavy}
                    labelClassName="-top-14 sm:-top-11"
                  />
                )}
                {snapshot.phase !== 'WAITING' && (
                  <>
                    <div className={`mb-2 short:mb-1 inline-flex items-center gap-2.5 rounded-lg border border-[#D4AF37]/45 bg-black/75 px-3.5 py-1.5 short:px-3 short:py-0.5 shadow-md ${canHeroChoice ? 'short:hidden' : ''}`}>
                      <PotChipPile totalPot={snapshot.totalPot} baseUnit={snapshot.ante} />
                      <div className="flex items-baseline gap-2">
                        <span className="text-[11px] font-semibold text-[#D4AF37]">TOTAL POT</span>
                        <span className="font-mono-num text-sm sm:text-base font-bold text-[#FFF6DC]">
                          <AnimatedChipCount value={snapshot.totalPot} />
                        </span>
                      </div>
                    </div>

                    <div className={`text-xs short:text-[11px] font-bold text-[#7DD3FC] bg-black/55 px-3 py-1 short:py-0.5 rounded-md border border-[#38BDF8]/30 ${canHeroChoice ? 'short:hidden' : ''}`}>
                      {PHASE_LABELS[snapshot.phase] ?? snapshot.phase}
                    </div>

                    {/* Showdown Banner */}
                    {snapshot.phase === 'SHOWDOWN' && snapshot.winners.length > 0 && (
                      <div className="relative z-30 mt-3 short:mt-1 flex flex-col items-center gap-2 short:gap-1">
                        <div className="rounded-lg border border-emerald-500/50 bg-[#071A12]/94 px-4 py-1.5 short:py-0.5 text-center shadow-lg">
                          {snapshot.winners.map((w, idx) => {
                            const names = w.winnerIds
                              .map((id) => snapshot.seats.find((s) => s?.playerId === id)?.name ?? '')
                              .join(', ');
                            return (
                              <div key={idx} className="text-xs sm:text-sm short:text-[11px] font-bold text-emerald-200">
                                {names} · <span className="text-[#F5E0A3]">{w.handNameKo}</span> (+{w.amount.toLocaleString()})
                              </div>
                            );
                          })}
                        </div>
                        {isHost && (
                          <button
                            type="button"
                            onClick={onNextHand}
                            className="inline-flex items-center gap-1 rounded-md bg-[#D4AF37] px-3 py-1 short:py-0.5 text-[11px] font-bold text-[#09120E] hover:bg-[#E2BE4C]"
                          >
                            <Play className="h-3 w-3" />
                            <span>다음 핸드 바로 시작</span>
                          </button>
                        )}
                      </div>
                    )}

                    {snapshot.paused && (
                      <div className="relative z-30 mt-2 inline-flex items-center gap-1.5 rounded-lg border border-amber-400/50 bg-black/85 px-3 py-1 text-xs font-bold text-amber-300">
                        <Pause className="h-3.5 w-3.5" />
                        <span>일시정지됨</span>
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          </div>

          {snapshot.phase === 'WAITING' && (
            <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center p-3">
              <div className="pointer-events-auto flex flex-col items-center text-center max-w-[205px] sm:max-w-sm short:max-w-xs rounded-xl border border-[#D4AF37]/40 bg-[#071610]/94 px-3.5 py-3 sm:px-5 sm:py-4 short:px-4 short:py-2.5 shadow-2xl">
                <div className="text-[11px] sm:text-xs font-medium text-[#D4AF37]">
                  참여 인원 {snapshot.seats.filter(Boolean).length} / {maxSeats}명
                </div>
                <h2 className="mt-1 text-sm sm:text-lg short:text-sm font-bold text-white leading-snug">
                  {playableCount < 2 ? '친구를 기다리는 중입니다' : '세븐 포커 준비 완료'}
                </h2>
                <div className="mt-2.5 sm:mt-3.5 short:mt-2 flex flex-wrap items-center justify-center gap-1.5 sm:gap-2">
                  {isHost && hasEmptySeat && (
                    <button
                      type="button"
                      onClick={() => onAddBot()}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-[#12261E] px-2.5 py-1.5 sm:px-3 sm:py-2 text-xs font-semibold text-white hover:bg-[#1A352A]"
                    >
                      <Bot className="h-3.5 w-3.5 text-[#D4AF37]" />
                      <span>AI 추가</span>
                    </button>
                  )}
                  {isHost && playableCount >= 2 && (
                    <button
                      type="button"
                      onClick={onStartGame}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#D4AF37] px-3.5 py-1.5 sm:px-4 sm:py-2 text-xs font-bold text-[#09120E] hover:bg-[#E2BE4C]"
                    >
                      <Play className="h-3.5 w-3.5" />
                      <span>게임 시작</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* 5 Seat Slots */}
          {Array.from({ length: maxSeats }).map((_, visualIdx) => {
            const actualIdx = (anchorSeatIndex + visualIdx) % maxSeats;
            const seat = snapshot.seats[actualIdx] ?? null;
            const placement = FIVE_SEAT_PLACEMENTS[visualIdx % FIVE_SEAT_PLACEMENTS.length];
            const isHero = seat?.playerId === snapshot.youPlayerId;
            const portraitScaleClass =
              visualIdx === 0
                ? ''
                : visualIdx === 1
                  ? 'origin-bottom-left scale-[0.80] sm:scale-100'
                  : visualIdx === 2
                    ? 'origin-top-left scale-[0.80] sm:scale-100'
                    : visualIdx === 3
                      ? 'origin-top-right scale-[0.80] sm:scale-100'
                      : 'origin-bottom-right scale-[0.80] sm:scale-100';
            const shortScaleClass =
              visualIdx === 0
                ? 'short:origin-bottom short:scale-[0.82]'
                : visualIdx === 1
                  ? 'short:origin-left short:scale-[0.78]'
                  : visualIdx === 4
                    ? 'short:origin-right short:scale-[0.78]'
                    : 'short:origin-top short:scale-[0.78]';
            return (
              <div
                key={actualIdx}
                className={`absolute z-20 ${placement.posClass} ${portraitScaleClass} ${shortScaleClass}`}
              >
                <OnFireAura streak={seat ? (streaks[seat.playerId] ?? 0) : 0}>
                <ThrowTargetButton
                  enabled={Boolean(seat && !isHero && snapshot.youSeatIndex >= 0 && onThrowProp)}
                  seatIndex={actualIdx}
                  shaken={shakenSeat === actualIdx}
                  onThrow={(seatIndex, propId) => onThrowProp?.(seatIndex, propId)}
                >
                <SevenSeatCard
                  seatIndex={actualIdx}
                  seat={seat}
                  isHero={isHero}
                  isHost={isHost}
                  canSitHere={snapshot.youSeatIndex === -1}
                  hideCardsOnShort={Boolean(isHero && canHeroChoice)}
                  handNumber={snapshot.handNumber}
                  phase={snapshot.phase}
                  fourColor={fourColor}
                  turnProgress={turnProgress}
                  winAmount={seat ? (winAmountByPlayer[seat.playerId] ?? 0) : 0}
                  reaction={reactions[actualIdx]}
                  betOffsetClass={placement.betOffsetClass}
                  onSitDown={onSitDown}
                  onAddBot={onAddBot}
                  onRemoveBot={onRemoveBot}
                  onSeventhRevealChange={isHero ? setSeventhRevealed : undefined}
                  tellNode={
                    seat &&
                    shouldShowOpponentTell(nowMs - turnStartedAtMs, isHero, Boolean(seat.isTurn)) ? (
                      <OpponentTellIndicator
                        kind={resolveOpponentTellKind(actualIdx, snapshot.totalPot, snapshot.ante)}
                      />
                    ) : undefined
                  }
                  chipTrickNode={
                    isHero && seat && seat.chips > 0 ? (
                      <ChipTrickStack enabled={!valid} pan={0} />
                    ) : undefined
                  }
                />
                </ThrowTargetButton>
                </OnFireAura>
              </div>
            );
          })}

          {/* Hero Interactive 4-Card Choice Picker (z-30 above all seats so mobile portrait never overlaps buttons) */}
          {canHeroChoice && (
            <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center p-2">
              <div className="pointer-events-auto rounded-xl border-2 border-[#D4AF37]/75 bg-[#081510]/96 px-4 py-3 sm:px-5 sm:py-4 short:px-3.5 short:py-2 shadow-2xl text-center max-w-[92vw]">
                <div className="text-xs short:text-[11px] font-bold text-[#F5E0A3]">
                  초이스! 버릴 패 1장과 오픈할 패 1장을 차례로 클릭하세요
                </div>
                <div className="mt-2.5 short:mt-1.5 flex items-center justify-center gap-2 short:gap-1.5">
                  {heroSeat.cards.map((entry, idx) => {
                    const isDiscard = discardIdx === idx;
                    const isOpen = openIdx === idx;
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => handleChoiceCardClick(idx)}
                        className={`relative rounded-lg transition-transform hover:-translate-y-1.5 ${
                          isDiscard
                            ? 'ring-2 ring-rose-500 opacity-60 scale-95'
                            : isOpen
                              ? 'ring-2 ring-emerald-400 -translate-y-2'
                              : ''
                        }`}
                      >
                        <PlayingCard card={entry.card} size="md" fourColor={fourColor} />
                        {isDiscard && (
                          <span className="absolute -bottom-2 left-1/2 -translate-x-1/2 rounded bg-rose-600 px-1.5 py-0.5 text-[10px] font-bold text-white whitespace-nowrap">
                            버림
                          </span>
                        )}
                        {isOpen && (
                          <span className="absolute -bottom-2 left-1/2 -translate-x-1/2 rounded bg-emerald-600 px-1.5 py-0.5 text-[10px] font-bold text-white whitespace-nowrap">
                            오픈
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
                <div className="mt-4 short:mt-2 flex items-center justify-center gap-2">
                  <button
                    type="button"
                    disabled={discardIdx === null || openIdx === null}
                    onClick={() => {
                      if (discardIdx !== null && openIdx !== null) {
                        pokerSound.playCardFlip();
                        onChoiceSubmit(discardIdx, openIdx);
                      }
                    }}
                    className="rounded-lg bg-[#D4AF37] px-4 py-1.5 short:py-1 text-xs font-bold text-[#09120E] disabled:opacity-35 hover:bg-[#E2BE4C]"
                  >
                    선택 확정
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      pokerSound.playCardFlip();
                      onChoiceSubmit(0, 1);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-white/20 bg-[#12241C] px-3 py-1.5 short:py-1 text-xs font-semibold text-[#D4DDD8] hover:text-white"
                  >
                    <Sparkles className="h-3 w-3 text-[#D4AF37]" />
                    <span>자동 선택</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </main>
        <SideRankingsPanel
          gameType="seven_poker"
          currentHandHint={maskedHandHint}
          variant="emerald"
        />
      </div>

      {/* Bottom Action Dock (fixed height prevents table jump on turn changes) */}
      <footer className="relative z-30 h-[170px] sm:h-[110px] short:h-[68px] shrink-0 overflow-hidden border-t border-white/10 bg-[#08120E]/96 px-3 py-2.5 sm:px-6 sm:py-3 short:py-1 short:px-3">
        <div className="mx-auto flex h-full max-w-6xl flex-col justify-between gap-2 sm:flex-row sm:items-end sm:justify-between short:flex-row short:items-center short:justify-between short:gap-2">
          <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-3 short:flex-row short:items-center short:gap-2 min-w-0 flex-1">
            <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar min-w-0 flex-1">
              <button
                type="button"
                onClick={() => setDrawerOpen((v) => !v)}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-white/15 bg-[#0E1B16] px-3 py-2 short:px-2 short:py-1 text-xs font-semibold text-[#D4DDD8] hover:bg-white/10 whitespace-nowrap"
              >
                <MessageSquare className="h-3.5 w-3.5" />
                <span className="short:hidden">채팅 · 기록</span>
                <span className="hidden short:inline">채팅</span>
              </button>
              {QUICK_REACTIONS.slice(0, 3).map((txt, idx) => (
                <button
                  key={txt}
                  type="button"
                  onClick={() => onSendReaction(txt)}
                  className={`${idx === 2 ? 'hidden sm:inline-flex' : 'inline-flex'} shrink-0 short:hidden rounded-lg border border-white/10 bg-[#0D1A14] px-2 py-1.5 text-[11px] text-[#D4DDD8] hover:border-[#D4AF37]/40 whitespace-nowrap`}
                >
                  {txt}
                </button>
              ))}
            </div>

            <div className="flex items-center justify-center sm:justify-start gap-2 min-w-0">
              {heroSeat && heroSeat.chips <= 0 && (
                <button
                  type="button"
                  onClick={onRebuy}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-[#10B981] px-4 py-2 short:px-2.5 short:py-1 text-xs font-bold text-[#052014] hover:bg-[#34D399] whitespace-nowrap"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>리바인 (+{snapshot.startingChips.toLocaleString()})</span>
                </button>
              )}
              {maskedHandHint && (
                <div
                  data-hand-hint-masked={maskedHandHint === '히든 확인 전' ? 'true' : 'false'}
                  className="text-xs sm:text-sm short:text-xs font-semibold text-[#F5E0A3] truncate min-w-0"
                >
                  <span className="short:hidden">현재 족보: </span>
                  <span className="text-white">{maskedHandHint}</span>
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-1 sm:flex-none flex-col items-stretch justify-end sm:items-end gap-2 short:flex-col short:items-end short:gap-1 shrink-0 min-w-0">
            {valid ? (
              <>
                {valid.canRaise && (
                  <div className="flex flex-wrap short:flex-nowrap items-center justify-end gap-1.5 short:gap-1 shrink-0">
                    {[
                      { label: '쿼터 (1/4)', shortLabel: '쿼터', val: Math.min(valid.maxRaiseTo, Math.max(valid.minRaiseTo, Math.round((snapshot.currentBet + potBasis * 0.25) / 10) * 10)) },
                      { label: '하프 (1/2)', shortLabel: '하프', val: Math.min(valid.maxRaiseTo, Math.max(valid.minRaiseTo, Math.round((snapshot.currentBet + potBasis * 0.5) / 10) * 10)) },
                      { label: '풀 (Full)', shortLabel: '풀', val: Math.min(valid.maxRaiseTo, Math.max(valid.minRaiseTo, Math.round((snapshot.currentBet + potBasis) / 10) * 10)) },
                      { label: '올인', shortLabel: '올인', val: valid.maxRaiseTo },
                    ].map((preset) => (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => {
                          pokerSound.playChipClick();
                          setRaiseAmount(preset.val);
                        }}
                        className={`rounded px-2.5 py-1 short:px-2 short:py-0.5 text-[11px] font-semibold border transition-all whitespace-nowrap ${
                          raiseAmount === preset.val
                            ? 'border-[#D4AF37] bg-[#D4AF37]/25 text-[#F5E0A3]'
                            : 'border-white/15 bg-[#0D1A14] text-[#C4CEC8] hover:text-white'
                        }`}
                      >
                        <span className="short:hidden">{preset.label}</span>
                        <span className="hidden short:inline">{preset.shortLabel}</span>
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => {
                        pokerSound.playChipClick();
                        setRaiseAmount(valid.minRaiseTo);
                      }}
                      aria-label="베팅 초기화"
                      className="rounded border border-white/15 bg-[#0D1A14] p-1 text-[#9AA8A0] hover:text-white short:hidden"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                    </button>
                    <BetAmountInput
                      value={raiseAmount}
                      min={valid.minRaiseTo}
                      max={valid.maxRaiseTo}
                      onCommit={setRaiseAmount}
                      ariaLabel="직접 베팅 금액"
                      className="w-[4.8rem] rounded border border-white/15 bg-[#0D1A14] px-1.5 py-1 text-[11px] font-mono-num font-bold text-[#F5E0A3] focus:border-[#D4AF37] focus:outline-none"
                    />
                  </div>
                )}

                <div className="grid grid-cols-3 gap-2 sm:flex sm:items-center short:flex short:items-center short:gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleBetAction('FOLD')}
                    className="rounded-lg border border-rose-500/40 bg-[#2A1215] px-4 py-2.5 short:px-2.5 short:py-1 text-xs sm:text-sm short:text-xs font-bold text-rose-200 hover:bg-[#3B181C] whitespace-nowrap"
                  >
                    다이
                  </button>
                  {valid.canCheck ? (
                    <button
                      type="button"
                      onClick={() => handleBetAction('CHECK')}
                      className="rounded-lg border border-emerald-500/40 bg-[#0E3323] px-4 py-2.5 short:px-2.5 short:py-1 text-xs sm:text-sm short:text-xs font-bold text-emerald-100 hover:bg-[#144731] whitespace-nowrap"
                    >
                      체크
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleBetAction('CALL')}
                      className="rounded-lg border border-emerald-500/40 bg-[#0E3323] px-4 py-2.5 short:px-2.5 short:py-1 text-xs sm:text-sm short:text-xs font-bold text-emerald-100 hover:bg-[#144731] font-mono-num whitespace-nowrap"
                    >
                      콜 {valid.callAmount.toLocaleString()}
                    </button>
                  )}
                  {valid.canRaise ? (
                    <button
                      type="button"
                      onClick={() => handleBetAction(valid.isBet ? 'BET' : 'RAISE', raiseAmount)}
                      className="rounded-lg bg-[#D4AF37] px-4 py-2.5 short:px-2.5 short:py-1 text-xs sm:text-sm short:text-xs font-bold text-[#09120E] hover:bg-[#E2BE4C] font-mono-num whitespace-nowrap"
                    >
                      {raiseAmount >= valid.maxRaiseTo
                        ? `올인 ${raiseAmount.toLocaleString()}`
                        : valid.isBet
                          ? `베팅 ${raiseAmount.toLocaleString()}`
                          : `레이즈 ${raiseAmount.toLocaleString()}`}
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled
                      className="rounded-lg border border-white/10 bg-white/5 px-4 py-2.5 short:px-2.5 short:py-1 text-xs text-white/30 cursor-not-allowed whitespace-nowrap"
                    >
                      베팅 불가
                    </button>
                  )}
                </div>
              </>
            ) : (
              <div className="flex min-h-[42px] short:min-h-0 items-center justify-center sm:justify-end rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-2 short:border-0 short:bg-transparent short:p-0 text-xs text-[#8D9C94] whitespace-nowrap">
                {snapshot.phase === 'CHOICE'
                  ? '초이스 선택을 진행 중입니다'
                  : snapshot.phase === 'SHOWDOWN'
                    ? '잠시 후 다음 핸드가 시작됩니다'
                    : '다른 플레이어의 베팅을 기다리는 중입니다'}
              </div>
            )}
          </div>
        </div>
      </footer>

      {/* Chat/Log Drawer */}
      {drawerOpen && (
        <aside className="absolute bottom-[174px] sm:bottom-[114px] short:bottom-[72px] left-3 z-40 flex h-72 short:h-56 w-80 max-w-[calc(100vw-24px)] flex-col rounded-xl border border-[#D4AF37]/30 bg-[#0A1510]/96 shadow-2xl">
          <div className="flex items-center justify-between border-b border-white/10 px-3 py-2">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setDrawerTab('chat')}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold ${
                  drawerTab === 'chat' ? 'bg-[#D4AF37]/20 text-[#F5E0A3]' : 'text-[#8D9C94]'
                }`}
              >
                채팅
              </button>
              <button
                type="button"
                onClick={() => setDrawerTab('log')}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold ${
                  drawerTab === 'log' ? 'bg-[#D4AF37]/20 text-[#F5E0A3]' : 'text-[#8D9C94]'
                }`}
              >
                진행 기록
              </button>
            </div>
            <button type="button" onClick={() => setDrawerOpen(false)} className="text-xs text-[#8D9C94] hover:text-white">
              닫기
            </button>
          </div>
          <div className="flex-1 overflow-y-auto px-3 py-2 space-y-1.5 text-xs">
            {drawerTab === 'chat'
              ? snapshot.chatMessages.map((m) => (
                  <div key={m.id} className={m.isSystem ? 'text-[#D4AF37]' : 'text-white'}>
                    {!m.isSystem && <strong className="text-[#93C5FD] mr-1">{m.playerName}:</strong>}
                    <span>{m.text}</span>
                  </div>
                ))
              : snapshot.handLogs.map((l) => (
                  <div key={l.id} className={l.kind === 'win' ? 'text-emerald-300 font-semibold' : 'text-[#C4CEC8]'}>
                    {l.text}
                  </div>
                ))}
          </div>
          {drawerTab === 'chat' && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!chatText.trim()) return;
                onSendChat(chatText.trim());
                setChatText('');
              }}
              className="flex items-center gap-1.5 border-t border-white/10 p-2"
            >
              <input
                type="text"
                value={chatText}
                onChange={(e) => setChatText(e.target.value)}
                placeholder="메시지..."
                className="flex-1 rounded-lg border border-white/15 bg-[#060E0B] px-2.5 py-1.5 text-xs text-white focus:outline-none"
              />
              <button type="submit" className="rounded-lg bg-[#D4AF37] p-1.5 text-[#09120E]" aria-label="전송">
                <Send className="h-3.5 w-3.5" />
              </button>
            </form>
          )}
        </aside>
      )}
    </div>
  );
};

interface SevenSeatCardProps {
  seatIndex: number;
  seat: SevenPokerPublicSeat | null;
  isHero: boolean;
  isHost: boolean;
  canSitHere: boolean;
  hideCardsOnShort?: boolean;
  handNumber: number;
  phase: string;
  fourColor: boolean;
  turnProgress: number;
  winAmount: number;
  reaction?: SeatReaction;
  betOffsetClass: string;
  onSitDown: (seatIndex: number) => void;
  onAddBot: (seatIndex: number) => void;
  onRemoveBot: (seatIndex: number) => void;
  onSeventhRevealChange?: (revealed: boolean) => void;
  tellNode?: React.ReactNode;
  chipTrickNode?: React.ReactNode;
}

const SevenSeatCard: React.FC<SevenSeatCardProps> = ({
  seatIndex,
  seat,
  isHero,
  isHost,
  canSitHere,
  hideCardsOnShort = false,
  handNumber,
  phase,
  fourColor,
  turnProgress,
  winAmount,
  reaction,
  betOffsetClass,
  onSitDown,
  onAddBot,
  onRemoveBot,
  onSeventhRevealChange,
  tellNode,
  chipTrickNode,
}) => {
  const [revealedMap, setRevealedMap] = useState<Record<number, boolean>>({});

  useEffect(() => {
    setRevealedMap({});
  }, [handNumber]);

  const lastIdx = seat && seat.cards.length > 0 ? seat.cards.length - 1 : -1;
  const isSeventhRevealed =
    !isHero ||
    phase !== 'BET_7' ||
    lastIdx < 0 ||
    Boolean(seat?.cards[lastIdx]?.faceUp) ||
    Boolean(revealedMap[lastIdx]);

  useEffect(() => {
    if (isHero && onSeventhRevealChange) {
      onSeventhRevealChange(isSeventhRevealed);
    }
  }, [isHero, isSeventhRevealed, onSeventhRevealChange]);

  const setCardRevealed = (idx: number, nextRevealed: boolean) => {
    setRevealedMap((prev) => ({ ...prev, [idx]: nextRevealed }));
  };

  if (!seat) {
    return (
      <div className="flex flex-col items-center justify-center w-24 h-16 rounded-xl border border-dashed border-white/20 bg-[#081510]/65 text-center">
        {canSitHere ? (
          <button
            type="button"
            onClick={() => onSitDown(seatIndex)}
            className="flex flex-col items-center gap-0.5 text-[11px] font-medium text-[#C4CEC8] hover:text-[#F5E0A3]"
          >
            <UserPlus className="h-3.5 w-3.5" />
            <span>착석</span>
          </button>
        ) : isHost ? (
          <button
            type="button"
            onClick={() => onAddBot(seatIndex)}
            className="flex flex-col items-center gap-0.5 text-[11px] font-medium text-[#8D9C94] hover:text-[#F5E0A3]"
          >
            <Bot className="h-3.5 w-3.5" />
            <span>+ AI</span>
          </button>
        ) : (
          <span className="text-[11px] text-[#5B6B63]">빈 자리</span>
        )}
      </div>
    );
  }

  return (
    <div className="relative flex flex-col items-center">
      {tellNode}
      {reaction && (
        <div className="animate-reaction-bubble pointer-events-none absolute -top-9 z-30 rounded-lg border border-[#D4AF37]/50 bg-[#102019] px-2.5 py-1 text-xs font-semibold text-[#FFF4D2] shadow-lg whitespace-nowrap">
          {reaction.text}
        </div>
      )}

      {winAmount > 0 && (
        <div className="animate-win-gain pointer-events-none absolute -top-7 z-30 rounded-md bg-emerald-500 px-2 py-0.5 font-mono-num text-xs font-extrabold text-[#052014] shadow-lg whitespace-nowrap">
          +{winAmount.toLocaleString()}
        </div>
      )}

      {seat.betThisRound > 0 && (
        <div className={`animate-chip-toss pointer-events-none absolute z-20 ${betOffsetClass}`}>
          <ChipStack amount={seat.betThisRound} />
        </div>
      )}

      {/* Cards Row (overlapping fan for up to 7 cards) */}
      {seat.cards.length > 0 && (
        <div className={`mb-1 flex items-center -space-x-3 sm:-space-x-2.5 ${seat.folded ? 'opacity-40' : ''} ${hideCardsOnShort ? 'short:hidden' : ''}`}>
          {seat.cards.map((entry, idx) => {
            const isHiddenCard = !entry.faceUp;
            const isSeventhHidden = isHiddenCard && idx === seat.cards.length - 1 && phase === 'BET_7';
            const canSqueeze = isHero && isHiddenCard && !seat.folded && phase !== 'SHOWDOWN' && phase !== 'CHOICE';
            const defaultVisible = !isSeventhHidden;
            const isCardRevealed =
              phase === 'SHOWDOWN' ||
              phase === 'CHOICE' ||
              seat.folded ||
              (revealedMap[idx] ?? defaultVisible);

            if (canSqueeze && entry.card) {
              return (
                <SqueezePlayingCard
                  key={`${idx}-${entry.card.rank}-${entry.card.suit}`}
                  card={entry.card}
                  size="sm"
                  fourColor={fourColor}
                  revealed={isCardRevealed}
                  onRevealChange={(val) => setCardRevealed(idx, val)}
                  showHint={isSeventhHidden && !isCardRevealed}
                  hintText="7구 ↑쪼기"
                  resetKey={`sp-${handNumber}-${phase}-${idx}`}
                />
              );
            }

            const shouldUseFlip3D = Boolean(entry.card) && (entry.faceUp || isHero || phase === 'SHOWDOWN');
            if (shouldUseFlip3D && entry.card) {
              return (
                <FlipCard3D
                  key={`${idx}-${entry.card.rank}-${entry.card.suit}`}
                  card={entry.card}
                  faceDown={false}
                  size={isHero ? 'sm' : 'xs'}
                  fourColor={fourColor}
                  flipKey={`sp-${handNumber}-${idx}-${entry.card.rank}-${entry.card.suit}-${entry.faceUp ? 'up' : phase === 'SHOWDOWN' ? 'sd' : 'hd'}`}
                  delayMs={phase === 'SHOWDOWN' && !entry.faceUp ? idx * 65 : 0}
                  className={entry.faceUp ? 'ring-1 ring-[#38BDF8]/50' : ''}
                />
              );
            }

            return (
              <div key={idx} className="animate-card-deal">
                <PlayingCard
                  card={entry.card}
                  faceDown={!entry.card}
                  size={isHero ? 'sm' : 'xs'}
                  fourColor={fourColor}
                  className={entry.faceUp ? 'ring-1 ring-[#38BDF8]/50' : ''}
                />
              </div>
            );
          })}
        </div>
      )}

      {/* Nameplate */}
      <div
        className={`relative w-36 sm:w-40 rounded-xl border px-2.5 py-1.5 shadow-xl ${
          seat.isWinner
            ? 'border-[#10B981] bg-[#0B291D]'
            : seat.isTurn
              ? 'border-[#D4AF37] bg-[#13261E] shadow-[0_0_20px_rgba(212,175,55,0.45)]'
              : 'border-white/15 bg-[#0A1712]/95'
        } ${seat.folded ? 'opacity-60' : ''}`}
      >
        <div className="flex items-center justify-between gap-1">
          <div className="flex items-center gap-1 min-w-0">
            {seat.isBoss && (
              <span className="rounded bg-[#0284C7] px-1 py-0.5 text-[9px] font-bold text-white shrink-0">보스</span>
            )}
            <span className={`truncate text-[13px] sm:text-sm font-bold ${isHero ? 'text-[#F5E0A3]' : 'text-white'}`}>
              {seat.name}
            </span>
          </div>
          {isHost && seat.isBot && (
            <button
              type="button"
              onClick={() => onRemoveBot(seatIndex)}
              aria-label={`${seat.name} 제거`}
              className="rounded p-0.5 text-[#7D8C84] hover:text-rose-300"
            >
              <X className="h-3 w-3" />
            </button>
          )}
        </div>

        <div className="mt-0.5 flex items-center justify-between gap-1.5">
          <div className="flex items-center gap-1 min-w-0">
            {chipTrickNode}
            <SeatChipTower chips={seat.chips} baseUnit={100} compact />
            <span className="font-mono-num text-[13px] sm:text-sm font-extrabold text-[#F5E0A3]">{seat.chips.toLocaleString()}</span>
          </div>
          {seat.folded ? (
            <span className="text-xs text-rose-400 font-semibold">다이</span>
          ) : seat.allIn ? (
            <span className="text-xs text-rose-300 font-bold">올인</span>
          ) : seat.lastAction ? (
            <span className="text-xs text-emerald-300 font-semibold">{seat.lastAction}</span>
          ) : null}
        </div>

        {seat.isTurn && (
          <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-white/10">
            <div className="h-full bg-[#D4AF37]" style={{ width: `${Math.round(turnProgress * 100)}%` }} />
          </div>
        )}
      </div>
    </div>
  );
};
