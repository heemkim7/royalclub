import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Bot,
  Eye,
  MessageSquare,
  Minus,
  Pause,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Send,
  Settings,
} from 'lucide-react';
import type {
  ActionKind,
  Card,
  PreActionKind,
  SeatReaction,
  TableSnapshot,
} from '../poker/types';
import {
  detectDoubleTap,
  getDealerPuckAnchor,
  getDealerShoeOrigin,
  getPotClinkIntensity,
  getTableHeatLevel,
  maskHoldemHandHint,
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
  TurnSpotlight,
} from './PhysicalTable';
import { PlayerSeat } from './PlayerSeat';
import { SideRankingsPanel } from './SideRankingsPanel';
import { TableMotionLayer, getOvalSeatAnchor } from './TableMotionLayer';
import type { FlightItem } from './TableMotionLayer';
import { BetAmountInput } from './BetAmountInput';
import { FlipCard3D, ImpactBurst } from './TactileEffects';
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
import {
  dealFlightTiming,
  formatShowdownHandRankKo,
  getBetSpotAnchor,
  holdemQuickBetPresets,
  holdemSeatCardPlacement,
} from '../utils/holdemTablePolish';

interface PokerTableProps {
  snapshot: TableSnapshot;
  reactions: Record<number, SeatReaction>;
  fourColor: boolean;
  muted: boolean;
  onToggleMuted: () => void;
  onOpenRankings: () => void;
  onOpenSettings: () => void;
  onAction: (action: ActionKind, amount?: number) => void;
  onSitDown: (seatIndex: number) => void;
  onAddBot: (seatIndex?: number) => void;
  onRemoveBot: (seatIndex: number) => void;
  onStartGame: () => void;
  onNextHand: () => void;
  onRebuy: () => void;
  onRevealCards: () => void;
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

const QUICK_REACTIONS = ['👏 나이스!', '🔥 올인!', '😎 블러프?', '😅 아쉽다', '👍 굿게임'];

interface SeatPlacement {
  posClass: string;
  betOffsetClass: string;
}

const SIX_MAX_PLACEMENTS: SeatPlacement[] = [
  { posClass: 'left-1/2 -translate-x-1/2 bottom-0 sm:-bottom-5 short:bottom-0', betOffsetClass: '-top-12 short:-top-9 left-1/2 -translate-x-1/2' },
  { posClass: 'left-0.5 sm:left-4 bottom-[20%] sm:bottom-[24%] short:left-1 short:bottom-[10%]', betOffsetClass: 'left-full ml-1.5 top-1/2 -translate-y-1/2' },
  { posClass: 'left-0.5 sm:left-4 top-[14%] sm:top-[10%] short:left-1 short:top-[6%]', betOffsetClass: 'left-full ml-1.5 top-1/2 -translate-y-1/2' },
  { posClass: 'left-1/2 -translate-x-1/2 top-1 sm:top-2 short:top-0', betOffsetClass: '-bottom-9 short:-bottom-7 left-1/2 -translate-x-1/2' },
  { posClass: 'right-0.5 sm:right-4 top-[14%] sm:top-[10%] short:right-1 short:top-[6%]', betOffsetClass: 'right-full mr-1.5 top-1/2 -translate-y-1/2' },
  { posClass: 'right-0.5 sm:right-4 bottom-[20%] sm:bottom-[24%] short:right-1 short:bottom-[10%]', betOffsetClass: 'right-full mr-1.5 top-1/2 -translate-y-1/2' },
];

const NINE_MAX_PLACEMENTS: SeatPlacement[] = [
  { posClass: 'left-1/2 -translate-x-1/2 -bottom-5 sm:-bottom-5 short:bottom-0', betOffsetClass: '-top-12 short:-top-9 left-1/2 -translate-x-1/2' },
  { posClass: 'left-0 sm:left-[12%] bottom-[14%] sm:bottom-[2%] short:left-[10%] short:bottom-0', betOffsetClass: '-top-10 left-1/2 -translate-x-1/2 sm:left-full sm:ml-1 sm:top-1/2 sm:-translate-y-1/2 sm:translate-x-0' },
  { posClass: 'left-0 sm:left-2 top-[47%] -translate-y-1/2 sm:top-[52%] short:left-1 short:top-[52%]', betOffsetClass: 'left-full ml-1.5 top-1/2 -translate-y-1/2' },
  { posClass: 'left-0 sm:left-[5%] top-[16%] sm:top-[12%] short:left-[2%] short:top-[8%]', betOffsetClass: '-bottom-7 left-1/2 -translate-x-1/2' },
  { posClass: 'left-[29%] sm:left-[33%] -translate-x-1/2 -top-5 sm:-top-5 short:top-0', betOffsetClass: '-bottom-8 short:-bottom-6 left-1/2 -translate-x-1/2' },
  { posClass: 'left-[71%] sm:left-[67%] -translate-x-1/2 -top-5 sm:-top-5 short:top-0', betOffsetClass: '-bottom-8 short:-bottom-6 left-1/2 -translate-x-1/2' },
  { posClass: 'right-0 sm:right-[5%] top-[16%] sm:top-[12%] short:right-[2%] short:top-[8%]', betOffsetClass: '-bottom-7 left-1/2 -translate-x-1/2' },
  { posClass: 'right-0 sm:right-2 top-[47%] -translate-y-1/2 sm:top-[52%] short:right-1 short:top-[52%]', betOffsetClass: 'right-full mr-1.5 top-1/2 -translate-y-1/2' },
  { posClass: 'right-0 sm:right-[12%] bottom-[14%] sm:bottom-[2%] short:right-[10%] short:bottom-0', betOffsetClass: '-top-10 left-1/2 -translate-x-1/2 sm:right-full sm:mr-1 sm:top-1/2 sm:-translate-y-1/2 sm:left-auto sm:translate-x-0' },
];

function cardKey(c: Card): string {
  return `${c.rank}-${c.suit}`;
}

export const PokerTable: React.FC<PokerTableProps> = ({
  snapshot,
  reactions,
  fourColor,
  muted,
  onToggleMuted,
  onOpenRankings,
  onOpenSettings,
  onAction,
  onSitDown,
  onAddBot,
  onRemoveBot,
  onStartGame,
  onNextHand,
  onRebuy,
  onRevealCards,
  onSendChat,
  onSendReaction,
  onLeaveRoom,
  lastThrow = null,
  onThrowProp,
}) => {
  const [raiseAmount, setRaiseAmount] = useState(snapshot.settings.bigBlind * 2);
  const [preAction, setPreAction] = useState<PreActionKind>('NONE');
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
  const [heroCardsRevealed, setHeroCardsRevealed] = useState(false);
  const [spotlightActive, setSpotlightActive] = useState(false);
  const [flashState, setFlashState] = useState<{ key: number; tone: 'gold' | 'crimson' | 'white' }>({ key: 0, tone: 'gold' });
  const [ripples, setRipples] = useState<TableRippleItem[]>([]);
  const [gestureToast, setGestureToast] = useState<{ key: number; text: string } | null>(null);
  const [turnStartedAtMs, setTurnStartedAtMs] = useState<number>(Date.now());

  const prevSnapRef = useRef<TableSnapshot | null>(null);
  const prevTurnActiveRef = useRef(false);
  const lastHeroClickActionRef = useRef<{ hand: number; street: string; time: number } | null>(null);
  const lastTickSecRef = useRef<number>(-1);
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
    const rtid = window.setTimeout(() => {
      setRipples((prev) => prev.filter((r) => r.id !== rid));
    }, 520);
    flightTimersRef.current.push(rtid);

    toastSeqRef.current += 1;
    const tid = toastSeqRef.current;
    setGestureToast({ key: tid, text });
    const gtid = window.setTimeout(() => {
      setGestureToast((curr) => (curr && curr.key === tid ? null : curr));
    }, 1150);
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
        return { ...it, id: `fl-${flightSeqRef.current}` };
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

  // Reset Hero reveal guard when a new hand starts (Wait for PlayerSeat to emit updated state)
  useEffect(() => {
    setHeroCardsRevealed(false);
  }, [snapshot.handNumber]);

  // Keep a lightweight clock running while an opponent turn is active so Tells appear at >= 3s
  const activeSeatTurnIdx = snapshot.seats.findIndex((s) => Boolean(s?.isTurn));
  useEffect(() => {
    setTurnStartedAtMs(Date.now());
  }, [activeSeatTurnIdx, snapshot.handNumber, snapshot.street]);

  useEffect(() => {
    if (activeSeatTurnIdx < 0 || snapshot.validActions || snapshot.paused) return;
    const t = setInterval(() => setNowMs(Date.now()), 500);
    return () => clearInterval(t);
  }, [activeSeatTurnIdx, snapshot.validActions, snapshot.paused]);

  const isHost = snapshot.hostId === snapshot.youPlayerId;
  const maxSeats = snapshot.settings.maxSeats;
  const anchorSeatIndex = snapshot.youSeatIndex >= 0 ? snapshot.youSeatIndex : 0;
  const heroSeat = snapshot.youSeatIndex >= 0 ? snapshot.seats[snapshot.youSeatIndex] : null;
  const canSitAnywhere = snapshot.youSeatIndex === -1;
  const reducedMotion = usePrefersReducedMotion();
  const fxEnabled = fxLevel !== 'off' && !reducedMotion;
  const shuffleActive = useRiffleShuffle(snapshot.handNumber, fxEnabled);
  const seatAnchor = useCallback(
    (seatIndex: number) => {
      const visualIdx = (seatIndex - anchorSeatIndex + maxSeats) % maxSeats;
      return getOvalSeatAnchor(visualIdx, maxSeats);
    },
    [anchorSeatIndex, maxSeats]
  );
  const muckFlights = useFoldMuck(snapshot.seats, seatAnchor, 'card', fxEnabled);
  const winnerIds = useMemo(
    () => Array.from(new Set(snapshot.winners.flatMap((w) => w.winnerIds))),
    [snapshot.winners]
  );
  const participantIds = useMemo(
    () => snapshot.seats.filter((s): s is NonNullable<typeof s> => Boolean(s)).map((s) => s.playerId),
    [snapshot.seats]
  );
  const streaks = useWinStreaks(
    snapshot.handNumber,
    snapshot.street === 'SHOWDOWN',
    winnerIds,
    participantIds
  );
  const heroWon = snapshot.street === 'SHOWDOWN' && winnerIds.includes(snapshot.youPlayerId);
  const tipVisible = useDealerTipOffer(heroWon, snapshot.handNumber);
  const moneyRainKey = useBigHandFinisher(
    snapshot.street === 'SHOWDOWN' ? snapshot.handNumber : null,
    snapshot.winners[0]?.handNameKo,
    {
      allInComeback:
        snapshot.street === 'SHOWDOWN' &&
        snapshot.winners.some((w) => w.winnerIds.includes(snapshot.youPlayerId)) &&
        snapshot.seats.some((s) => s && s.allIn),
    }
  );
  const { throws, shakenSeat } = useIncomingThrows(lastThrow);

  // Live clock tick for smooth turn countdown bars + final 5s urgency tick
  useEffect(() => {
    if (!snapshot.turnDeadline || snapshot.paused) {
      lastTickSecRef.current = -1;
      return;
    }
    const interval = setInterval(() => {
      const now = Date.now();
      setNowMs(now);
      if (snapshot.validActions && snapshot.turnDeadline) {
        const secLeft = Math.ceil((snapshot.turnDeadline - now) / 1000);
        if (secLeft >= 1 && secLeft <= 5 && secLeft !== lastTickSecRef.current) {
          lastTickSecRef.current = secLeft;
          pokerSound.playTimerTick();
        }
      }
    }, 120);
    return () => clearInterval(interval);
  }, [snapshot.turnDeadline, snapshot.paused, snapshot.validActions]);

  const turnProgress = useMemo(() => {
    if (!snapshot.turnDeadline || snapshot.settings.turnTimeoutSec <= 0) return 1;
    const totalMs = snapshot.settings.turnTimeoutSec * 1000;
    const remaining = Math.max(0, snapshot.turnDeadline - nowMs);
    return Math.min(1, remaining / totalMs);
  }, [snapshot.turnDeadline, snapshot.settings.turnTimeoutSec, nowMs]);

  // Reset raise slider & preAction when validActions / street / hand updates
  useEffect(() => {
    if (snapshot.validActions) {
      setRaiseAmount(snapshot.validActions.minRaiseTo);
    }
  }, [snapshot.validActions?.minRaiseTo, snapshot.validActions?.maxRaiseTo, snapshot.street, snapshot.handNumber]);

  useEffect(() => {
    setPreAction('NONE');
  }, [snapshot.handNumber, snapshot.street]);

  // Comprehensive sound FX engine reacting to ALL table updates (friends + AI + streets + wins)
  useEffect(() => {
    const prev = prevSnapRef.current;
    prevSnapRef.current = snapshot;
    const currentTurnIdx = snapshot.seats.findIndex((s) => Boolean(s?.isTurn));
    if (!prev) {
      lastTurnIndexRef.current = currentTurnIdx;
      if (snapshot.handNumber >= 1 && snapshot.street !== 'WAITING') {
        pokerSound.playCardDeal(0);
        pokerSound.playCardDeal(1);
        if (snapshot.validActions) {
          pokerSound.playTurnAlert();
        }
      }
      return;
    }

    const bb = snapshot.settings.bigBlind;

    // 1. New hand dealt -> sequential dealing card flights from dealer to occupied seats
    if (snapshot.handNumber > prev.handNumber) {
      pokerSound.playCardDeal(0);
      pokerSound.playCardDeal(1);
      const origin = getDealerShoeOrigin('playing');
      const dealItems: Omit<FlightItem, 'id'>[] = [];
      let delay = 0;
      for (let v = 0; v < maxSeats; v++) {
        const aIdx = (anchorSeatIndex + v) % maxSeats;
        const s = snapshot.seats[aIdx];
        if (!s || s.sittingOut) continue;
        const dst = getOvalSeatAnchor(v, maxSeats);
        const timing = dealFlightTiming(dealItems.length);
        dealItems.push({
          kind: 'card',
          fromX: origin.x,
          fromY: origin.y,
          toX: dst.x,
          toY: dst.y,
          delayMs: timing.delayMs,
          durationMs: timing.durationMs,
          rot0: -14,
          rot1: v % 2 === 0 ? 8 : -6,
        });
        delay = timing.delayMs;
      }
      enqueueFlights(dealItems, delay + 320);
    }

    // 2. Street transition -> chip sweep + community card deal snaps
    if (snapshot.street !== prev.street && snapshot.handNumber === prev.handNumber) {
      if (
        snapshot.street === 'FLOP' ||
        snapshot.street === 'TURN' ||
        snapshot.street === 'RIVER' ||
        snapshot.street === 'SHOWDOWN'
      ) {
        const sweepFromBets: Omit<FlightItem, 'id'>[] = [];
        prev.seats.forEach((prevSeat, idx) => {
          if (!prevSeat || prevSeat.betThisRound <= 0) return;
          const visIdx = (idx - anchorSeatIndex + maxSeats) % maxSeats;
          const src = getBetSpotAnchor(visIdx, maxSeats);
          for (let c = 0; c < 3; c++) {
            sweepFromBets.push({
              kind: 'chip',
              fromX: src.x + (c - 1) * 1.2,
              fromY: src.y,
              toX: 50 + (c - 1) * 1.4,
              toY: 44,
              delayMs: c * 28,
              durationMs: 280,
              color: c === 1 ? '#F5C451' : '#D4AF37',
            });
          }
        });
        if (sweepFromBets.length > 0) {
          enqueueFlights(sweepFromBets, 420);
          pokerSound.playChipSweep();
        }
      }
    }

    const newCards = snapshot.communityCards.length - prev.communityCards.length;
    if (newCards > 0 && snapshot.handNumber === prev.handNumber) {
      for (let i = 0; i < newCards; i++) {
        pokerSound.playCardFlip(i, (i - 1) * 0.22);
      }
      const boardLabel =
        snapshot.communityCards.length === 3
          ? '플랍!'
          : snapshot.communityCards.length === 4
            ? '턴!'
            : snapshot.communityCards.length === 5
              ? '리버!'
              : undefined;
      triggerImpact(boardLabel, 'gold', false);

      const origin = getDealerShoeOrigin('playing');
      const boardFlights: Omit<FlightItem, 'id'>[] = [];
      for (let i = 0; i < newCards; i++) {
        const slot = prev.communityCards.length + i;
        const timing = dealFlightTiming(i);
        boardFlights.push({
          kind: 'card',
          fromX: origin.x,
          fromY: origin.y,
          toX: 38 + slot * 6,
          toY: 48,
          delayMs: timing.delayMs,
          durationMs: timing.durationMs,
          rot0: -10,
          rot1: 4,
        });
      }
      enqueueFlights(boardFlights, newCards * 36 + 300);

      // Dramatic spotlight right before river showdown when pot is contested by all-in
      if (snapshot.communityCards.length === 5 && snapshot.seats.some((s) => s && !s.folded && s.allIn)) {
        triggerSpotlight(1450, true);
      }
    }

    // 3. Individual player actions (friends & AI bots)
    if (snapshot.handNumber === prev.handNumber) {
      snapshot.seats.forEach((seat, idx) => {
        if (!seat || !seat.lastAction) return;
        const prevSeat = prev.seats[idx];
        const changed =
          !prevSeat ||
          prevSeat.lastAction !== seat.lastAction ||
          prevSeat.lastActionAmount !== seat.lastActionAmount ||
          prevSeat.betThisRound !== seat.betThisRound;

        if (!changed) return;

        const visIdx = (idx - anchorSeatIndex + maxSeats) % maxSeats;
        const src = getOvalSeatAnchor(visIdx, maxSeats);
        const betSpot = getBetSpotAnchor(visIdx, maxSeats);
        const pan = screenXToPan(src.x);

        if (seat.lastAction === 'ALL_IN') {
          triggerImpact('올인!', 'crimson', true);
          triggerSpotlight(1400, true);
          cutinSeqRef.current += 1;
          fireCutin(resolvePokerAllInCutin(seat.name, seat.lastActionAmount, `pk-ai-${cutinSeqRef.current}`));
        }

        // Chip flight from seat to center pot on bet / call / raise / all-in
        if (
          seat.lastAction === 'BET' ||
          seat.lastAction === 'CALL' ||
          seat.lastAction === 'RAISE' ||
          seat.lastAction === 'ALL_IN'
        ) {
          const chipColor =
            seat.lastAction === 'ALL_IN' ? '#E11D48' : seat.lastAction === 'RAISE' ? '#F59E0B' : '#D4AF37';
          const count = seat.lastAction === 'ALL_IN' ? 5 : 3;
          const chipFlights: Omit<FlightItem, 'id'>[] = [];
          for (let c = 0; c < count; c++) {
            chipFlights.push({
              kind: 'chip',
              fromX: src.x + (c - count / 2) * 1.2,
              fromY: src.y + (c % 2 === 0 ? -1.2 : 1.2),
              toX: betSpot.x + (c - count / 2) * 1.3,
              toY: betSpot.y + (c % 2) * 1.1,
              delayMs: c * 26,
              durationMs: 250,
              color: chipColor,
            });
          }
          enqueueFlights(chipFlights, 420);
          const clink = getPotClinkIntensity(seat.lastActionAmount || bb, bb);
          pokerSound.playLayeredPotChips(
            seat.lastAction === 'ALL_IN' ? 7 : clink.count,
            seat.lastAction === 'ALL_IN' || clink.heavy,
            pan
          );
          if (seat.lastAction === 'RAISE' || seat.lastAction === 'ALL_IN') {
            const heat = getTableHeatLevel(
              snapshot.totalPot,
              bb,
              snapshot.street === 'TURN' || snapshot.street === 'RIVER',
              snapshot.seats.filter((s) => s && s.lastAction === 'RAISE').length
            );
            pokerSound.playEscalatingRaise(seat.lastAction === 'ALL_IN' ? 3 : heat, pan);
          }
        }

        // Avoid double-playing Hero's own just-clicked action sound
        const isHero = seat.playerId === snapshot.youPlayerId;
        const recentHeroClick =
          isHero &&
          lastHeroClickActionRef.current &&
          lastHeroClickActionRef.current.hand === snapshot.handNumber &&
          Date.now() - lastHeroClickActionRef.current.time < 900;

        if (recentHeroClick) return;

        if (seat.lastAction) {
          pokerSound.playBettingAction(seat.lastAction, seat.lastActionAmount >= bb * 4, false, pan);
        }
      });
    }

    // 4. Turn passed to an opponent seat
    const inBetting = snapshot.street !== 'WAITING' && snapshot.street !== 'SHOWDOWN';
    if (inBetting && currentTurnIdx !== lastTurnIndexRef.current) {
      lastTurnIndexRef.current = currentTurnIdx;
      if (!snapshot.validActions && currentTurnIdx >= 0) {
        pokerSound.playTurnPass();
      }
    } else if (!inBetting) {
      lastTurnIndexRef.current = currentTurnIdx;
    }

    // 5. Showdown spotlight + slowroll sequential reveal + staggered chip sweep + comic cut-in
    if (snapshot.street === 'SHOWDOWN' && prev.street !== 'SHOWDOWN') {
      if (!snapshot.wonByFold) {
        triggerSpotlight(1650, true);
        pokerSound.playCardFlip(0, -0.3);
        pokerSound.playCardFlip(1, 0.3);
      }
      triggerImpact(snapshot.wonByFold ? '승리!' : '쇼다운!', 'emerald', !snapshot.wonByFold);
      const won = snapshot.winners.some((w) => w.winnerIds.includes(snapshot.youPlayerId));
      if (won) pokerSound.playWinFanfare();
      else if (snapshot.winners.length > 0) pokerSound.playChipSweep();

      // Staggered chip sweep from center pot toward each winner seat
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
              fromY: 44 + (k % 2) * 1.2,
              toX: dst.x,
              toY: dst.y,
              delayMs: 80 + k * 42,
              durationMs: 360,
              color: k % 2 === 0 ? '#F5C451' : '#10B981',
            });
          }
        });
      });
      enqueueFlights(sweepItems, 780);
      const potClink = getPotClinkIntensity(snapshot.totalPot, bb);
      pokerSound.playLayeredPotChips(potClink.count, potClink.heavy, primaryWinPan);

      // Slowroll stagger before decisive comic cut-in so dramatic banner lands right on reveal
      const primaryWinner = snapshot.winners[0];
      if (primaryWinner && !snapshot.wonByFold) {
        const winnerSeat = snapshot.seats.find((s) => primaryWinner.winnerIds.includes(s?.playerId ?? ''));
        const runnerUpSeat = snapshot.seats
          .filter((s) => s && !s.folded && !primaryWinner.winnerIds.includes(s.playerId) && s.evaluatedHand)
          .sort((a, b) => (b?.evaluatedHand?.category ?? 0) - (a?.evaluatedHand?.category ?? 0))[0];
        cutinSeqRef.current += 1;
        const cutin = resolvePokerShowdownCutin({
          id: `pk-sd-${cutinSeqRef.current}`,
          wonByFold: snapshot.wonByFold,
          winnerName: winnerSeat?.name ?? '',
          winnerHandNameKo: primaryWinner.handNameKo,
          runnerUpHandNameKo: runnerUpSeat?.evaluatedHand?.nameKo ?? null,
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

  const handleActionClick = useCallback(
    (action: ActionKind, amount?: number) => {
      pokerSound.unlock();
      lastHeroClickActionRef.current = {
        hand: snapshot.handNumber,
        street: snapshot.street,
        time: Date.now(),
      };
      const effectiveAction: ActionKind =
        action === 'ALL_IN' || (amount && amount >= (snapshot.validActions?.maxRaiseTo ?? Infinity))
          ? 'ALL_IN'
          : action;
      pokerSound.playBettingAction(
        effectiveAction,
        (amount ?? 0) >= snapshot.settings.bigBlind * 4,
        true
      );
      onAction(action, amount);
    },
    [onAction, snapshot.handNumber, snapshot.street, snapshot.settings.bigBlind, snapshot.validActions?.maxRaiseTo]
  );

  // Execute pre-action automatically when it becomes Hero's turn
  useEffect(() => {
    const valid = snapshot.validActions;
    if (!valid || preAction === 'NONE') return;

    if (preAction === 'CHECK_FOLD') {
      setPreAction('NONE');
      handleActionClick(valid.canCheck ? 'CHECK' : 'FOLD');
    } else if (preAction === 'AUTO_CHECK') {
      setPreAction('NONE');
      if (valid.canCheck) {
        handleActionClick('CHECK');
      }
    }
  }, [snapshot.validActions, preAction, handleActionClick]);

  // Keyboard shortcuts for fast PC play (F = Fold, C = Check/Call, R = Raise/Bet)
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      const valid = snapshot.validActions;
      if (!valid) return;

      const key = e.key.toLowerCase();
      if (key === 'f' && valid.canFold) {
        e.preventDefault();
        handleActionClick('FOLD');
      } else if (key === 'c') {
        e.preventDefault();
        if (valid.canCheck) handleActionClick('CHECK');
        else if (valid.canCall) handleActionClick('CALL');
      } else if (key === 'r' && valid.canRaise) {
        e.preventDefault();
        handleActionClick(valid.isBet ? 'BET' : 'RAISE', raiseAmount);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [snapshot.validActions, raiseAmount, handleActionClick]);

  const winningCardKeys = useMemo(() => {
    const set = new Set<string>();
    if (snapshot.street === 'SHOWDOWN' && !snapshot.wonByFold) {
      for (const w of snapshot.winners) {
        for (const c of w.bestFive) {
          set.add(cardKey(c));
        }
      }
    }
    return set;
  }, [snapshot.street, snapshot.wonByFold, snapshot.winners]);

  const winAmountByPlayer = useMemo(() => {
    const map: Record<string, number> = {};
    if (snapshot.street === 'SHOWDOWN') {
      for (const w of snapshot.winners) {
        const share = Math.round(w.amount / Math.max(1, w.winnerIds.length));
        for (const id of w.winnerIds) {
          map[id] = (map[id] ?? 0) + share;
        }
      }
    }
    return map;
  }, [snapshot.street, snapshot.winners]);

  const handleSendChat = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatText.trim()) return;
    onSendChat(chatText.trim());
    setChatText('');
  };

  const placements = maxSeats === 9 ? NINE_MAX_PLACEMENTS : SIX_MAX_PLACEMENTS;
  const playableCount = snapshot.seats.filter((s) => s && !s.sittingOut && s.chips > 0).length;
  const hasEmptySeat = snapshot.seats.some((s) => s === null);
  const valid = snapshot.validActions;
  const bb = snapshot.settings.bigBlind;
  const heroWonByFold =
    snapshot.street === 'SHOWDOWN' &&
    snapshot.wonByFold &&
    snapshot.winners.some((w) => w.winnerIds.includes(snapshot.youPlayerId)) &&
    Boolean(heroSeat) &&
    !heroSeat?.revealedAtEnd;

  const potSizeForSizing = Math.max(bb * 2, snapshot.totalPot);

  const addChipToRaise = (delta: number) => {
    if (!valid) return;
    pokerSound.unlock();
    pokerSound.playChipClick();
    setRaiseAmount((prev) => {
      const base = prev < valid.minRaiseTo ? valid.minRaiseTo : prev;
      return Math.min(valid.maxRaiseTo, base + delta);
    });
  };

  const maskedHandHint = maskHoldemHandHint(
    snapshot.yourHandHint,
    heroCardsRevealed,
    snapshot.street === 'SHOWDOWN' || snapshot.street === 'WAITING' || Boolean(heroSeat?.folded)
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
        handleActionClick('CHECK');
      }
      return;
    }
    lastTapRef.current = { x: e.clientX, y: e.clientY, timeMs: now };
  };

  return (
    <div className={`relative flex h-[100dvh] w-full flex-col overflow-hidden bg-[#060E0B] text-[#F5F2EB] ${shakeActive ? 'animate-screen-shake' : ''}`}>
      <DramaticOverlay event={cutinEvent} onComplete={() => setCutinEvent(null)} />
      <ShowdownSpotlightOverlay active={spotlightActive && snapshot.street !== 'SHOWDOWN'} />
      <ImpactFlashOverlay flashKey={flashState.key} tone={flashState.tone} />
      {/* Subtle room ambiance vignette */}
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(19,58,42,0.28)_0%,rgba(6,14,11,0.96)_78%)]" />

      {/* Top Perimeter HUD Bar */}
      <header className="relative z-30 flex items-center justify-between gap-2 sm:gap-3 border-b border-white/10 bg-[#08120E]/95 px-3 py-2 sm:px-5 short:py-1 short:px-2.5">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
          <div className="flex items-center gap-2 min-w-0">
            <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0 text-[#D4AF37]" aria-hidden="true">
              <path
                d="M12 3C9 7 5.5 9.5 5.5 13a3.5 3.5 0 0 0 5.3 3c-.1 1.3-.6 2.5-1.6 3.5h5.6c-1-1-1.5-2.2-1.6-3.5a3.5 3.5 0 0 0 5.3-3C18.5 9.5 15 7 12 3Z"
                fill="currentColor"
              />
            </svg>
            <span className="font-semibold text-xs sm:text-sm text-[#F5E0A3] truncate">
              {snapshot.settings.roomName}
            </span>
          </div>

          <div className="hidden md:flex items-center gap-2 text-xs text-[#9AA8A0] whitespace-nowrap tabular-nums shrink-0">
            <span>블라인드 {snapshot.settings.smallBlind.toLocaleString()}/{snapshot.settings.bigBlind.toLocaleString()}</span>
            <span aria-hidden="true">·</span>
            <span>핸드 #{snapshot.handNumber}</span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {isHost && hasEmptySeat && (
            <button
              type="button"
              onClick={() => onAddBot()}
              aria-label="빈 좌석에 AI 추가"
              className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/35 bg-[#0D241A] px-2 sm:px-2.5 py-1.5 short:py-1 short:px-2 text-xs font-semibold text-emerald-200 hover:bg-[#133325] transition-colors whitespace-nowrap"
            >
              <Bot className="h-3.5 w-3.5 text-emerald-400" />
              <span className="hidden sm:inline">+ AI</span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenRankings}
            aria-label="족보 가이드"
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#0E1B16] px-2.5 py-1.5 short:py-1 short:px-2 text-xs font-medium text-[#D4DDD8] hover:bg-white/10 transition-colors whitespace-nowrap"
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
            className="rounded-lg border border-white/15 bg-[#0E1B16] p-1.5 short:p-1 text-[#D4DDD8] hover:bg-white/10 transition-colors"
          >
            <Settings className="h-4 w-4" />
          </button>
          <TableHeaderExit
            onLeave={onLeaveRoom}
            seated={snapshot.youSeatIndex >= 0}
            handInProgress={isHandActivelyInProgress('holdem', snapshot.street)}
            tone="emerald"
          />
        </div>
      </header>

      {/* Main Felt Arena + Persistent Side Hand Rankings */}
      <div className="relative z-10 flex flex-1 min-h-0 overflow-hidden">
        <main className="relative flex flex-1 items-center justify-center px-1.5 py-1 sm:px-8 lg:px-6 xl:px-10 sm:py-10 short:py-1 short:px-3 min-h-0 min-w-0">
        <div className="relative w-full max-w-[980px] h-full max-h-[548px] sm:max-h-[520px] short:max-h-full overflow-visible">
          <TableMotionLayer flights={flights} />
          <RiffleShuffleOverlay active={shuffleActive} />
          <FoldMuckLayer flights={muckFlights} />
          <ThrowFlightLayer throws={throws} getAnchor={seatAnchor} />
          <MoneyRainCanvas burstKey={moneyRainKey} />
          <DealerShoe variant="playing" />
          <DealerTipButton visible={tipVisible} />
          <div className="hidden sm:block">
            <GestureTipBadge text="팁: 빈 테이블 두 번 탭 = 체크" />
          </div>
          {/* Outer Mahogany / Leather Rail */}
          <div className="casino-leather-rail absolute inset-2 sm:inset-6 short:inset-y-2 short:inset-x-4 rounded-[150px] sm:rounded-[260px] p-2.5 sm:p-4 short:p-2 border border-[#C9A227]/35">
            <TableHeatRailGlow
              heatLevel={getTableHeatLevel(
                snapshot.totalPot,
                bb,
                snapshot.street === 'TURN' || snapshot.street === 'RIVER' || snapshot.street === 'SHOWDOWN',
                snapshot.seats.filter((s) => s && s.lastAction === 'RAISE').length
              )}
            />
            {/* Inner Brass Trim + Emerald Felt */}
            <div
              onPointerUp={handleFeltPointerUp}
              className={`relative h-full w-full overflow-hidden rounded-[132px] sm:rounded-[240px] border-2 border-[#E0C36A]/55 bg-[#0C4A2E] shadow-[inset_0_0_45px_rgba(0,0,0,0.65),inset_0_8px_18px_rgba(0,0,0,0.28)] ${
                spotlightActive && fxLevel === 'high' ? 'felt-spotlight-zoom' : ''
              }`}
            >
              <TableRippleLayer ripples={ripples} />
              <GestureToast message={gestureToast?.text ?? null} toastKey={gestureToast?.key ?? 0} />
              <img
                src="/src/assets/images/vegas_poker_felt_1796958819831.jpg"
                alt="라스베가스 포커 테이블 펠트"
                referrerPolicy="no-referrer"
                className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-70"
              />
              <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_center,transparent_40%,rgba(4,20,13,0.55)_100%)]" />
              <PhysicalFeltLayers variant="emerald" />
              {(() => {
                const turnIdx = snapshot.seats.findIndex((s) => Boolean(s?.isTurn));
                const turnVis = turnIdx >= 0 ? (turnIdx - anchorSeatIndex + maxSeats) % maxSeats : -1;
                const turnPos = turnVis >= 0 ? getOvalSeatAnchor(turnVis, maxSeats) : { x: 50, y: 50 };
                const dealerIdx = snapshot.seats.findIndex((s) => Boolean(s?.isDealer));
                const dealerVis = dealerIdx >= 0 ? (dealerIdx - anchorSeatIndex + maxSeats) % maxSeats : -1;
                const dealerPos = dealerVis >= 0 ? getOvalSeatAnchor(dealerVis, maxSeats) : { x: 50, y: 18 };
                const puckPos = getDealerPuckAnchor(dealerPos.x, dealerPos.y);
                return (
                  <>
                    <TurnSpotlight xPct={turnPos.x} yPct={turnPos.y} active={turnVis >= 0 && snapshot.street !== 'WAITING'} />
                    <DealerPuck xPct={puckPos.x} yPct={puckPos.y} visible={dealerVis >= 0 && snapshot.street !== 'WAITING'} />
                  </>
                );
              })()}

              {/* Center Community Zone */}
              <div className={`relative flex h-full w-full flex-col items-center justify-center px-3 pb-[12%] pt-[8%] sm:px-4 sm:pb-[10%] sm:pt-[6%] ${tableThud ? 'animate-table-thud' : ''}`}>
                {snapshot.street !== 'WAITING' && (
                  <>
                    {/* Total Pot with Stacked Chip Pile */}
                    <div className="mb-3 short:mb-1.5 flex flex-col items-center gap-1 sm:mb-4" data-testid="pot-display">
                      <div className="inline-flex max-w-[92%] items-center gap-2 rounded-lg border border-[#D4AF37]/45 bg-black/70 px-2.5 py-1 sm:gap-2.5 sm:px-3.5 short:px-2.5 short:py-0.5 shadow-md">
                        <PotChipPile totalPot={snapshot.totalPot} baseUnit={bb} />
                        <div className="flex items-baseline gap-1.5 whitespace-nowrap">
                          <span className="text-[10px] sm:text-[11px] short:text-[10px] font-semibold text-[#D4AF37] tracking-wider">POT</span>
                          <span className="font-mono-num text-sm sm:text-base short:text-xs font-bold text-[#FFF6DC]">
                            <AnimatedChipCount value={snapshot.totalPot} />
                          </span>
                        </div>
                      </div>
                      {snapshot.pots.length > 1 && (
                        <div className="flex flex-wrap items-center justify-center gap-2 text-[11px] font-mono-num text-[#D5DFD9]">
                          {snapshot.pots.map((p, idx) => (
                            <span key={idx} className="bg-black/55 px-2 py-0.5 rounded border border-white/10">
                              {idx === 0 ? '메인' : `사이드${idx}`} {p.amount.toLocaleString()}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* 5 Community Card Slots */}
                    <div className={`relative mt-1 flex items-center justify-center gap-1 sm:mt-1 sm:gap-2.5 short:gap-1 ${snapshot.street === 'SHOWDOWN' ? 'max-sm:scale-[0.68] max-sm:-translate-y-3 sm:-translate-y-4' : 'max-sm:scale-[0.70] max-sm:-translate-y-6 sm:-translate-y-4'}`} data-testid="community-cards">
                      {centerBurst && (
                        <ImpactBurst
                          burstKey={centerBurst.key}
                          label={centerBurst.label}
                          tone={centerBurst.tone}
                          heavy={centerBurst.heavy}
                        />
                      )}
                      {Array.from({ length: 5 }).map((_, idx) => {
                        const card = snapshot.communityCards[idx];
                        if (!card) {
                          return (
                            <div
                              key={idx}
                              className="w-[52px] h-[74px] sm:w-[66px] sm:h-[92px] short:w-10 short:h-[56px] rounded-[7px] border border-white/15 bg-black/20"
                              aria-hidden="true"
                            />
                          );
                        }
                        const isWinCard = winningCardKeys.size > 0 && winningCardKeys.has(cardKey(card));
                        return (
                          <FlipCard3D
                            key={`${card.rank}-${card.suit}`}
                            card={card}
                            size="md"
                            fourColor={fourColor}
                            highlighted={isWinCard}
                            dimmed={winningCardKeys.size > 0 && !isWinCard}
                            flipKey={`comm-${snapshot.handNumber}-${card.rank}-${card.suit}`}
                            delayMs={snapshot.street === 'SHOWDOWN' ? idx * 90 : (idx < 3 ? idx : 0) * 70}
                          />
                        );
                      })}
                    </div>

                    {/* Showdown Winner Banner */}
                    {snapshot.street === 'SHOWDOWN' && heroWonByFold && (
                      <button
                        type="button"
                        onClick={onRevealCards}
                        className="relative z-[12] mt-1.5 inline-flex items-center gap-1 rounded-md border border-[#D4AF37]/40 bg-black/70 px-2.5 py-1 text-[11px] font-semibold text-[#F5E0A3] hover:bg-black/90"
                      >
                        <Eye className="h-3 w-3" />
                        <span>내 패 공개하기</span>
                      </button>
                    )}

                    {/* Paused notice */}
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

          {/* WAITING Lobby Prompt (z-30 above all seats so mobile never clips or overlaps buttons) */}
          {snapshot.street === 'WAITING' && (
            <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center p-3">
              <div className="pointer-events-auto flex flex-col items-center text-center max-w-[205px] sm:max-w-sm short:max-w-xs rounded-xl border border-[#D4AF37]/40 bg-[#071610]/94 px-3.5 py-3 sm:px-5 sm:py-4 short:px-4 short:py-2.5 shadow-2xl">
                <div className="text-[11px] sm:text-xs font-medium text-[#D4AF37]">
                  참여 인원 {snapshot.seats.filter(Boolean).length} / {maxSeats}명
                </div>
                <h2 className="mt-1 text-sm sm:text-lg short:text-sm font-bold text-white leading-snug">
                  {playableCount < 2 ? '친구를 기다리는 중입니다' : '게임을 시작할 준비가 되었습니다'}
                </h2>
                <p className="mt-1 hidden sm:block short:hidden text-xs text-[#A3B1AA]">
                  설정 메뉴에서 초대 코드를 공유하거나 AI를 추가하세요.
                </p>

                <div className="mt-2.5 sm:mt-3.5 short:mt-2 flex flex-wrap items-center justify-center gap-1.5 sm:gap-2">
                  {isHost && hasEmptySeat && (
                    <button
                      type="button"
                      onClick={() => onAddBot()}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-[#12261E] px-2.5 py-1.5 sm:px-3 sm:py-2 text-xs font-semibold text-[#E2E6E3] hover:bg-[#1A352A]"
                    >
                      <Bot className="h-3.5 w-3.5 text-[#D4AF37]" />
                      <span>AI 봇 추가</span>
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

          {/* Oval Positioned Seats (Hero always rotated to visual slot 0 = bottom-center) */}
          {Array.from({ length: maxSeats }).map((_, visualIdx) => {
            const actualIdx = (anchorSeatIndex + visualIdx) % maxSeats;
            const seat = snapshot.seats[actualIdx] ?? null;
            const placement = placements[visualIdx];
            const isHero = seat?.playerId === snapshot.youPlayerId;
            const seatPosClass =
              snapshot.street === 'SHOWDOWN' && maxSeats === 6 && visualIdx === 1
                ? 'left-0.5 sm:left-3 bottom-[14%] sm:bottom-[2%] short:left-1 short:bottom-[10%]'
                : snapshot.street === 'SHOWDOWN' && maxSeats === 6 && visualIdx === 5
                  ? 'right-0.5 sm:right-3 bottom-[14%] sm:bottom-[2%] short:right-1 short:bottom-[10%]'
                  : snapshot.street === 'SHOWDOWN' && maxSeats === 6 && visualIdx === 2
                    ? 'left-0.5 sm:left-4 top-[12%] sm:top-[0%] short:left-1 short:top-[6%]'
                    : snapshot.street === 'SHOWDOWN' && maxSeats === 6 && visualIdx === 4
                      ? 'right-0.5 sm:right-4 top-[12%] sm:top-[0%] short:right-1 short:top-[6%]'
                      : placement.posClass;
            const portraitScaleClass =
              visualIdx === 0
                ? ''
                : maxSeats === 9
                  ? visualIdx === 1
                    ? 'origin-bottom-left scale-[0.72] sm:scale-100'
                    : visualIdx === 2
                      ? 'origin-left scale-[0.72] sm:scale-100'
                      : visualIdx === 3
                        ? 'origin-top-left scale-[0.72] sm:scale-100'
                        : visualIdx === 4 || visualIdx === 5
                          ? 'origin-top scale-[0.72] sm:scale-100'
                          : visualIdx === 6
                            ? 'origin-top-right scale-[0.72] sm:scale-100'
                            : visualIdx === 7
                              ? 'origin-right scale-[0.72] sm:scale-100'
                              : 'origin-bottom-right scale-[0.72] sm:scale-100'
                  : visualIdx === 1
                    ? 'origin-bottom-left scale-[0.9] sm:scale-100'
                    : visualIdx === 2
                      ? 'origin-top-left scale-[0.9] sm:scale-100'
                      : visualIdx === 3
                        ? 'origin-top scale-[0.9] sm:scale-100'
                        : visualIdx === 4
                          ? 'origin-top-right scale-[0.9] sm:scale-100'
                          : 'origin-bottom-right scale-[0.9] sm:scale-100';
            const shortScaleClass =
              visualIdx === 0
                ? 'short:origin-bottom short:scale-[0.82]'
                : maxSeats === 9
                  ? 'short:scale-[0.72]'
                  : visualIdx === 3
                    ? 'short:origin-top short:scale-[0.78]'
                    : visualIdx <= 2
                      ? 'short:origin-left short:scale-[0.78]'
                      : 'short:origin-right short:scale-[0.78]';

            return (
              <div
                key={actualIdx}
                className={`absolute z-20 ${seatPosClass} ${portraitScaleClass} ${shortScaleClass}`}
              >
                <OnFireAura streak={seat ? (streaks[seat.playerId] ?? 0) : 0}>
                  <ThrowTargetButton
                    enabled={Boolean(seat && !isHero && snapshot.youSeatIndex >= 0 && onThrowProp)}
                    seatIndex={actualIdx}
                    shaken={shakenSeat === actualIdx}
                    onThrow={(seatIndex, propId) => onThrowProp?.(seatIndex, propId)}
                  >
                    <PlayerSeat
                      seatIndex={actualIdx}
                      seat={seat}
                      isHero={isHero}
                      isHost={isHost}
                      canSitHere={canSitAnywhere}
                      fourColor={fourColor}
                      handNumber={snapshot.handNumber}
                      street={snapshot.street}
                      turnProgress={turnProgress}
                      winAmount={seat ? (winAmountByPlayer[seat.playerId] ?? 0) : 0}
                      winningCardKeys={winningCardKeys}
                      wonByFold={snapshot.wonByFold}
                      reaction={reactions[actualIdx]}
                      betOffsetClass={placement.betOffsetClass}
                      onSitDown={onSitDown}
                      onAddBot={onAddBot}
                      onRemoveBot={onRemoveBot}
                      onRevealStateChange={isHero ? setHeroCardsRevealed : undefined}
                      cardPlacement={holdemSeatCardPlacement({
                        visualIdx,
                        maxSeats,
                        isHero: Boolean(isHero),
                        showdown: snapshot.street === 'SHOWDOWN',
                      })}
                      tellNode={
                        seat &&
                        shouldShowOpponentTell(nowMs - turnStartedAtMs, isHero, Boolean(seat.isTurn)) ? (
                          <OpponentTellIndicator
                            kind={resolveOpponentTellKind(actualIdx, snapshot.totalPot, bb)}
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
        </div>
      </main>
        <SideRankingsPanel
          gameType="holdem"
          currentHandHint={maskedHandHint}
          variant="emerald"
        />
      </div>

      {/* Bottom Perimeter Action Dock (fixed height prevents table jump on turn changes) */}
      <footer className={`relative z-30 h-[236px] sm:h-[148px] short:h-[78px] shrink-0 overflow-hidden border-t bg-[#08120E]/96 px-2.5 py-1.5 sm:px-6 sm:py-3 short:py-1 short:px-3 ${
        valid ? 'border-[#F5D76E]/55 shadow-[0_-10px_28px_rgba(245,196,66,0.16)]' : 'border-white/10'
      }`} data-hero-turn={valid ? 'true' : 'false'}>
        <div className="mx-auto flex h-full max-w-6xl flex-col justify-between gap-1.5 sm:flex-row sm:items-end sm:justify-between short:flex-row short:items-center short:justify-between short:gap-2">
          {/* Left + Center: Chat/Log toggle, Reactions, Rebuy & Hand Hint */}
          <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-3 short:flex-row short:items-center short:gap-2 min-w-0 flex-1">
            <div className="flex items-center justify-between sm:justify-start gap-2 min-w-0 flex-1">
              <button
                type="button"
                onClick={() => setDrawerOpen((v) => !v)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 sm:px-3 py-2 short:px-2 short:py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  drawerOpen
                    ? 'border-[#D4AF37] bg-[#162C22] text-[#F5E0A3]'
                    : 'border-white/15 bg-[#0E1B16] text-[#D4DDD8] hover:bg-white/10'
                }`}
              >
                <MessageSquare className="h-3.5 w-3.5" />
                <span className="short:hidden">채팅 · 기록</span>
                <span className="hidden short:inline">채팅</span>
              </button>

              <div className="flex items-center gap-1 overflow-x-auto no-scrollbar min-w-0 flex-1 sm:flex-initial short:hidden">
                {QUICK_REACTIONS.slice(0, 3).map((emojiText, idx) => (
                  <button
                    key={emojiText}
                    type="button"
                    onClick={() => onSendReaction(emojiText)}
                    className={`${idx === 2 ? 'hidden sm:inline-flex' : 'inline-flex'} rounded-lg border border-white/10 bg-[#0D1A14] px-2 py-1.5 text-[11px] text-[#D4DDD8] hover:border-[#D4AF37]/40 hover:text-white whitespace-nowrap transition-colors shrink-0`}
                  >
                    {emojiText}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => onSendReaction(QUICK_REACTIONS[3])}
                  className="hidden sm:inline-flex rounded-lg border border-white/10 bg-[#0D1A14] px-2 py-1.5 text-[11px] text-[#D4DDD8] hover:border-[#D4AF37]/40 hover:text-white whitespace-nowrap transition-colors shrink-0"
                >
                  {QUICK_REACTIONS[3]}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-center sm:justify-start gap-2 min-w-0">
              {heroSeat && heroSeat.chips <= 0 && (snapshot.street === 'WAITING' || snapshot.street === 'SHOWDOWN' || heroSeat.folded) && (
                <button
                  type="button"
                  onClick={onRebuy}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-[#10B981] px-4 py-2 short:px-2.5 short:py-1 text-xs font-bold text-[#052014] hover:bg-[#34D399] shadow-md whitespace-nowrap active:scale-95 transition-transform"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>리바인 (+{snapshot.settings.startingChips.toLocaleString()})</span>
                </button>
              )}

              {maskedHandHint && (
                <div
                  data-hand-hint-masked={maskedHandHint === '카드 확인 중...' ? 'true' : 'false'}
                  className="text-xs sm:text-sm short:text-xs font-semibold text-[#F5E0A3] truncate min-w-0"
                >
                  <span className="short:hidden">현재 족보: </span>
                  <span className="text-white">{maskedHandHint}</span>
                </div>
              )}
            </div>
          </div>

          {/* Right: Commercial Action Controls with Tactile Casino Chips or Pre-Action Toggles */}
          <div className="flex flex-1 sm:flex-none flex-col items-stretch justify-end sm:items-end gap-2 short:flex-col short:items-end short:gap-1 shrink-0 min-w-0">
            {valid ? (
              <>
                {valid.canRaise && (
                  <div className="flex flex-col items-stretch sm:items-end gap-1.5 short:gap-0.5 shrink-0">
                    {/* Tactile Clickable Casino Chips (+1BB, +3BB, +5BB, +10BB) + Reset */}
                    <div className="hidden sm:flex items-center justify-between sm:justify-end gap-1.5 short:hidden">
                      <span className="text-[11px] text-[#9AA8A0] hidden sm:inline mr-1">칩 추가:</span>
                      {[
                        { label: `+${bb}`, delta: bb, bg: 'bg-[#0284C7] border-[#BAE6FD]' },
                        { label: `+${bb * 3}`, delta: bb * 3, bg: 'bg-[#C81E2B] border-[#FECACA]' },
                        { label: `+${bb * 5}`, delta: bb * 5, bg: 'bg-[#6D28D9] border-[#DDD6FE]' },
                        { label: `+${bb * 10}`, delta: bb * 10, bg: 'bg-[#1F2937] border-[#E5E7EB]' },
                      ].map((chip) => (
                        <button
                          key={chip.label}
                          type="button"
                          onClick={() => addChipToRaise(chip.delta)}
                          className={`inline-flex items-center justify-center rounded-full border-2 border-dashed px-2.5 py-1 font-mono-num text-[11px] font-bold text-white shadow-md transition-transform active:scale-90 hover:brightness-110 whitespace-nowrap ${chip.bg}`}
                          title={`${chip.delta.toLocaleString()} 칩 추가`}
                        >
                          {chip.label}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => {
                          pokerSound.playChipClick();
                          setRaiseAmount(valid.minRaiseTo);
                        }}
                        aria-label="베팅 금액 초기화"
                        title="최소 금액으로 초기화"
                        className="rounded-lg border border-white/15 bg-[#0D1A14] p-1.5 text-[#9AA8A0] hover:text-white active:scale-90 transition-transform"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    {/* Sizing Presets + Slider */}
                    <div className="flex flex-wrap short:flex-nowrap items-center justify-between sm:justify-end gap-1.5 short:gap-1 shrink-0">
                      <div className="flex items-center gap-1">
                        {holdemQuickBetPresets({
                          minRaiseTo: valid.minRaiseTo,
                          maxRaiseTo: valid.maxRaiseTo,
                          currentBet: snapshot.currentBet,
                          potSize: potSizeForSizing,
                        }).map((preset) => (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() => {
                              pokerSound.playChipClick();
                              setRaiseAmount(preset.value);
                            }}
                            className={`min-h-[44px] sm:min-h-0 rounded-lg px-2.5 py-1 short:px-2 short:py-0.5 text-[12px] sm:text-[11px] font-semibold border transition-all active:scale-95 whitespace-nowrap ${
                              raiseAmount === preset.value
                                ? 'border-[#D4AF37] bg-[#D4AF37]/25 text-[#F5E0A3]'
                                : 'border-white/15 bg-[#0D1A14] text-[#C4CEC8] hover:text-white'
                            }`}
                          >
                            {preset.shortLabel}
                          </button>
                        ))}
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          aria-label="베팅 금액 감소"
                          onClick={() => {
                            pokerSound.playChipClick();
                            setRaiseAmount((v) => Math.max(valid.minRaiseTo, v - bb));
                          }}
                          className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded border border-white/15 bg-[#0D1A14] p-1 text-[#C4CEC8] hover:text-white active:scale-90 transition-transform sm:min-h-0 sm:min-w-0"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <input
                          type="range"
                          aria-label="베팅 금액 슬라이더"
                          min={valid.minRaiseTo}
                          max={valid.maxRaiseTo}
                          step={Math.max(10, Math.floor(bb / 2))}
                          value={raiseAmount}
                          onChange={(e) => setRaiseAmount(Number(e.target.value))}
                          className="poker-slider w-[88px] sm:w-32 min-h-[44px] sm:min-h-0"
                        />
                        <BetAmountInput
                          value={raiseAmount}
                          min={valid.minRaiseTo}
                          max={valid.maxRaiseTo}
                          onCommit={setRaiseAmount}
                          ariaLabel="직접 베팅 금액"
                          className="w-[4.8rem] min-h-[44px] sm:min-h-0 rounded border border-white/15 bg-[#0D1A14] px-1.5 py-1 text-[12px] sm:text-[11px] font-mono-num font-bold text-[#F5E0A3] focus:border-[#D4AF37] focus:outline-none"
                        />
                        <button
                          type="button"
                          aria-label="베팅 금액 증가"
                          onClick={() => {
                            pokerSound.playChipClick();
                            setRaiseAmount((v) => Math.min(valid.maxRaiseTo, v + bb));
                          }}
                          className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded border border-white/15 bg-[#0D1A14] p-1 text-[#C4CEC8] hover:text-white active:scale-90 transition-transform sm:min-h-0 sm:min-w-0"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {/* Fold / Check-Call / Bet-Raise Buttons */}
                <div className="grid grid-cols-3 gap-2 sm:flex sm:items-center short:flex short:items-center short:gap-1 shrink-0" data-testid="hero-actions">
                  <button
                    type="button"
                    onClick={() => handleActionClick('FOLD')}
                    className="min-h-[44px] rounded-lg border border-rose-500/40 bg-[#2A1215] px-3 py-2.5 short:px-2.5 short:py-1 text-sm sm:text-sm short:text-xs font-bold text-rose-200 hover:bg-[#3B181C] active:scale-95 transition-all whitespace-nowrap"
                  >
                    폴드 <span className="hidden sm:inline short:hidden text-[10px] opacity-65">[F]</span>
                  </button>

                  {valid.canCheck ? (
                    <button
                      type="button"
                      onClick={() => handleActionClick('CHECK')}
                      className="min-h-[44px] rounded-lg border border-emerald-500/40 bg-[#0E3323] px-3 py-2.5 short:px-2.5 short:py-1 text-sm sm:text-sm short:text-xs font-bold text-emerald-100 hover:bg-[#144731] active:scale-95 transition-all whitespace-nowrap"
                    >
                      체크 <span className="hidden sm:inline short:hidden text-[10px] opacity-65">[C]</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleActionClick('CALL')}
                      className="min-h-[44px] rounded-lg border border-emerald-500/40 bg-[#0E3323] px-3 py-2.5 short:px-2.5 short:py-1 text-sm sm:text-sm short:text-xs font-bold text-emerald-100 hover:bg-[#144731] active:scale-95 transition-all whitespace-nowrap font-mono-num"
                    >
                      콜 {valid.callAmount.toLocaleString()}
                    </button>
                  )}

                  {valid.canRaise ? (
                    <button
                      type="button"
                      onClick={() => handleActionClick(valid.isBet ? 'BET' : 'RAISE', raiseAmount)}
                      className={`min-h-[44px] rounded-lg px-2 py-2.5 short:px-2.5 short:py-1 text-[13px] sm:text-sm short:text-xs font-bold shadow-[0_4px_14px_rgba(212,175,55,0.3)] active:scale-95 transition-all whitespace-nowrap font-mono-num ${
                        raiseAmount >= valid.maxRaiseTo
                          ? 'bg-rose-600 text-white hover:bg-rose-500 shadow-[0_4px_16px_rgba(244,63,94,0.4)]'
                          : 'bg-[#D4AF37] text-[#09120E] hover:bg-[#E2BE4C]'
                      }`}
                    >
                      {raiseAmount >= valid.maxRaiseTo
                        ? `올인 ${raiseAmount.toLocaleString()}`
                        : valid.isBet
                          ? `벳 ${raiseAmount.toLocaleString()}`
                          : `레이즈 ${raiseAmount.toLocaleString()}`}
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled
                      className="min-h-[44px] rounded-lg border border-white/10 bg-white/5 px-3 py-2.5 short:px-2.5 short:py-1 text-sm sm:text-sm short:text-xs font-semibold text-white/30 cursor-not-allowed whitespace-nowrap"
                    >
                      레이즈 불가
                    </button>
                  )}
                </div>
              </>
            ) : heroSeat && !heroSeat.folded && !heroSeat.allIn && snapshot.street !== 'WAITING' && snapshot.street !== 'SHOWDOWN' ? (
              <div className="flex min-h-[42px] short:min-h-0 items-center justify-center sm:justify-end gap-2 shrink-0 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 short:border-0 short:bg-transparent short:p-0">
                <button
                  type="button"
                  onClick={() => setPreAction((p) => (p === 'CHECK_FOLD' ? 'NONE' : 'CHECK_FOLD'))}
                  className={`rounded-lg border px-3 py-2 short:px-2.5 short:py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                    preAction === 'CHECK_FOLD'
                      ? 'border-[#D4AF37] bg-[#D4AF37]/25 text-[#F5E0A3]'
                      : 'border-white/15 bg-[#0E1B16] text-[#B8C4BD] hover:text-white'
                  }`}
                >
                  자동 체크/폴드
                </button>
                <button
                  type="button"
                  onClick={() => setPreAction((p) => (p === 'AUTO_CHECK' ? 'NONE' : 'AUTO_CHECK'))}
                  className={`rounded-lg border px-3 py-2 short:px-2.5 short:py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                    preAction === 'AUTO_CHECK'
                      ? 'border-emerald-400 bg-emerald-950/60 text-emerald-200'
                      : 'border-white/15 bg-[#0E1B16] text-[#B8C4BD] hover:text-white'
                  }`}
                >
                  자동 체크
                </button>
              </div>
            ) : (
              snapshot.street === 'SHOWDOWN' && snapshot.winners.length > 0 ? (
                <div className="flex w-full flex-col items-stretch gap-1.5 sm:items-end" data-winner-banner="true">
                  <div className="rounded-lg border-2 border-[#F5D76E] bg-[#120E04]/95 px-3 py-1.5 text-center shadow-[0_0_18px_rgba(245,196,66,0.3)] sm:text-right">
                    {snapshot.winners.map((w, idx) => {
                      const names = w.winnerIds
                        .map((id) => snapshot.seats.find((s) => s?.playerId === id)?.name ?? '')
                        .join(', ');
                      return (
                        <div key={idx} className="text-[12px] sm:text-sm font-black text-[#FFF6DC]">
                          {names} · <span className="text-[#F5D76E]">{formatShowdownHandRankKo(w.handNameKo)}</span> · 팟 +{w.amount.toLocaleString()}
                        </div>
                      );
                    })}
                  </div>
                  {isHost && (
                    <button
                      type="button"
                      onClick={onNextHand}
                      className="inline-flex min-h-[44px] items-center justify-center gap-1 rounded-md bg-[#D4AF37] px-3 py-1 text-[12px] font-bold text-[#09120E] hover:bg-[#E2BE4C] sm:min-h-0"
                    >
                      <Play className="h-3 w-3" />
                      <span>다음 핸드 바로 시작</span>
                    </button>
                  )}
                </div>
              ) : (
              <div className="flex min-h-[42px] short:min-h-0 items-center justify-center sm:justify-end rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-2 short:border-0 short:bg-transparent short:p-0 text-xs text-[#8D9C94] whitespace-nowrap">
                {snapshot.street === 'WAITING'
                  ? '호스트가 게임을 시작하면 카드가 분배됩니다'
                  : snapshot.street === 'SHOWDOWN'
                    ? '잠시 후 다음 핸드가 시작됩니다'
                    : '다른 플레이어의 행동을 기다리는 중입니다'}
              </div>
              )
            )}
          </div>
        </div>
      </footer>

      {/* Collapsible Chat & Hand Log Drawer */}
      {drawerOpen && (
        <aside className="absolute bottom-[248px] sm:bottom-[152px] short:bottom-[82px] left-3 z-40 flex h-72 short:h-56 w-80 max-w-[calc(100vw-24px)] flex-col rounded-xl border border-[#D4AF37]/30 bg-[#0A1510]/96 shadow-2xl">
          <div className="flex items-center justify-between border-b border-white/10 px-3 py-2">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setDrawerTab('chat')}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold ${
                  drawerTab === 'chat' ? 'bg-[#D4AF37]/20 text-[#F5E0A3]' : 'text-[#8D9C94] hover:text-white'
                }`}
              >
                테이블 채팅
              </button>
              <button
                type="button"
                onClick={() => setDrawerTab('log')}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold ${
                  drawerTab === 'log' ? 'bg-[#D4AF37]/20 text-[#F5E0A3]' : 'text-[#8D9C94] hover:text-white'
                }`}
              >
                핸드 기록
              </button>
            </div>
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              className="text-xs text-[#8D9C94] hover:text-white px-1.5"
            >
              닫기
            </button>
          </div>

          <div className="flex-1 overflow-y-auto px-3 py-2 space-y-1.5 text-xs">
            {drawerTab === 'chat' ? (
              snapshot.chatMessages.length === 0 ? (
                <div className="text-[#6B7A72] py-6 text-center">친구들과 대화를 나눠보세요.</div>
              ) : (
                snapshot.chatMessages.map((msg) => (
                  <div key={msg.id} className={msg.isSystem ? 'text-[#D4AF37]/90' : 'text-[#E8EDE9]'}>
                    {!msg.isSystem && <strong className="text-[#93C5FD] mr-1.5">{msg.playerName}:</strong>}
                    <span>{msg.text}</span>
                  </div>
                ))
              )
            ) : (
              snapshot.handLogs.map((log) => (
                <div
                  key={log.id}
                  className={
                    log.kind === 'win'
                      ? 'text-emerald-300 font-semibold'
                      : log.kind === 'street'
                        ? 'text-[#F5E0A3] font-semibold pt-1'
                        : 'text-[#C4CEC8]'
                  }
                >
                  {log.text}
                </div>
              ))
            )}
          </div>

          {drawerTab === 'chat' && (
            <form onSubmit={handleSendChat} className="flex items-center gap-1.5 border-t border-white/10 p-2">
              <input
                type="text"
                maxLength={120}
                value={chatText}
                onChange={(e) => setChatText(e.target.value)}
                placeholder="메시지 입력..."
                className="flex-1 rounded-md border border-white/15 bg-[#07100C] px-2.5 py-1.5 text-xs text-white placeholder-[#6B7A72] focus:border-[#D4AF37] focus:outline-none"
              />
              <button
                type="submit"
                aria-label="전송"
                className="rounded-md bg-[#D4AF37] p-1.5 text-[#09120E] hover:bg-[#E2BE4C]"
              >
                <Send className="h-3.5 w-3.5" />
              </button>
            </form>
          )}
        </aside>
      )}
    </div>
  );
};
