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
import { evaluateBlackjackHand } from '../games/blackjack';
import type { BlackjackHand, BlackjackOutcome } from '../games/blackjack';
import type { BlackjackSnapshot } from '../games/snapshotTypes';
import type { SeatReaction } from '../poker/types';
import {
  detectDoubleTap,
  detectHorizontalSwipe,
  getDealerShoeOrigin,
  getPotClinkIntensity,
  screenXToPan,
  shouldBlackjackDealerPeek,
} from '../utils/casinoStageLogic';
import type { TapPoint } from '../utils/casinoStageLogic';
import { resolveBlackjackCutin } from '../utils/dramaticTriggers';
import type { DramaticCutinEvent } from '../utils/dramaticTriggers';
import { FxToggleButton, useFxLevel } from '../utils/fxSettings';
import { pokerSound } from '../utils/sound';
import {
  ChipTrickStack,
  GestureTipBadge,
  GestureToast,
  ImpactFlashOverlay,
  LoungeAudioToggle,
  ShowdownSpotlightOverlay,
  TableRippleLayer,
} from './CasinoAtmosphere';
import type { TableRippleItem } from './CasinoAtmosphere';
import { AudioControlButton } from './AudioControls';
import { DramaticOverlay } from './DramaticOverlay';
import {
  BlackjackPeekCue,
  DealerShoe,
  PhysicalFeltLayers,
  SeatChipTower,
  TurnSpotlight,
} from './PhysicalTable';
import { SideRankingsPanel } from './SideRankingsPanel';
import { TableMotionLayer } from './TableMotionLayer';
import type { FlightItem } from './TableMotionLayer';
import { BetAmountInput } from './BetAmountInput';
import { FlipCard3D, ImpactBurst, SqueezePlayingCard } from './TactileEffects';
import { TableHeaderExit } from './TableHeaderExit';
import {
  DealerTipButton,
  MoneyRainCanvas,
  OnFireAura,
  RiffleShuffleOverlay,
  ThrowFlightLayer,
  ThrowTargetButton,
} from './TablePlayFx';
import {
  useBigHandFinisher,
  useDealerTipOffer,
  useIncomingThrows,
  usePrefersReducedMotion,
  useRiffleShuffle,
  useWinStreaks,
} from '../hooks/useTableCosmetics';
import { isHandActivelyInProgress } from '../utils/tableUxLogic';

interface BlackjackTableProps {
  snapshot: BlackjackSnapshot;
  reactions: Record<number, SeatReaction>;
  fourColor: boolean;
  muted: boolean;
  onToggleMuted: () => void;
  onOpenRankings: () => void;
  onOpenSettings: () => void;
  onConfirmBet: (amount?: number) => void;
  onAction: (action: 'HIT' | 'STAND' | 'DOUBLE' | 'SPLIT') => void;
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

const QUICK_REACTIONS = ['🂡 블랙잭!', '🔥 더블 다운!', '😬 16인데 받나?', '👏 딜러 버스트!'];

function outcomeBadge(outcome: BlackjackOutcome): { text: string; cls: string } | null {
  switch (outcome) {
    case 'BLACKJACK':
      return { text: 'BLACKJACK 3:2', cls: 'border-[#F5E0A3] bg-amber-500/30 text-[#FFF4D2]' };
    case 'WIN':
      return { text: '승리 WIN', cls: 'border-emerald-400/75 bg-emerald-500/25 text-emerald-100' };
    case 'PUSH':
      return { text: '푸시 무승부', cls: 'border-sky-400/60 bg-sky-500/20 text-sky-100' };
    case 'BUST':
      return { text: '버스트 BUST', cls: 'border-rose-400/75 bg-rose-900/50 text-rose-200' };
    case 'LOSE':
      return { text: '패배 LOSE', cls: 'border-rose-400/50 bg-rose-950/50 text-rose-300' };
    default:
      return null;
  }
}

export const BlackjackTable: React.FC<BlackjackTableProps> = ({
  snapshot,
  reactions,
  fourColor,
  muted,
  onToggleMuted,
  onOpenRankings,
  onOpenSettings,
  onConfirmBet,
  onAction,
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
  const minBet = Math.max(10, snapshot.ante);
  const mySeat = snapshot.youSeatIndex >= 0 ? snapshot.seats[snapshot.youSeatIndex] : null;
  const maxMyBet = mySeat ? Math.max(minBet, mySeat.chips) : minBet;
  const [betAmount, setBetAmount] = useState<number>(minBet);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<'chat' | 'log'>('chat');
  const [chatText, setChatText] = useState('');
  const [burstCue, setBurstCue] = useState<{
    key: number;
    label: string;
    tone: 'gold' | 'emerald' | 'crimson' | 'orange';
    heavy?: boolean;
  } | null>(null);

  const { fxLevel } = useFxLevel();
  const [cutinEvent, setCutinEvent] = useState<DramaticCutinEvent | null>(null);
  const [shakeActive, setShakeActive] = useState(false);
  const [flights, setFlights] = useState<FlightItem[]>([]);
  const [spotlightActive, setSpotlightActive] = useState(false);
  const [flashState, setFlashState] = useState<{ key: number; tone: 'gold' | 'crimson' | 'white' }>({ key: 0, tone: 'gold' });
  const [bustBanner, setBustBanner] = useState<string | null>(null);
  const [ripples, setRipples] = useState<TableRippleItem[]>([]);
  const [gestureToast, setGestureToast] = useState<{ key: number; text: string } | null>(null);

  const lastSoundSeqRef = useRef<number>(0);
  const prevSnapRef = useRef<BlackjackSnapshot | null>(null);
  const shakeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const spotlightTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const bustBannerTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const slowrollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flightTimersRef = useRef<number[]>([]);
  const lastTapRef = useRef<TapPoint | null>(null);
  const cardSwipeRef = useRef<{ x: number; y: number; timeMs: number } | null>(null);
  const flightSeqRef = useRef(0);
  const rippleSeqRef = useRef(0);
  const toastSeqRef = useRef(0);

  const spawnRippleAndToast = (clientX: number, clientY: number, rect: DOMRect, text: string) => {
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
  };

  const triggerSpotlight = (durationMs = 1400, withHeartbeat = true) => {
    if (fxLevel !== 'high') return;
    setSpotlightActive(true);
    if (withHeartbeat) pokerSound.playHeartbeatSuspense(2);
    if (spotlightTimerRef.current) clearTimeout(spotlightTimerRef.current);
    spotlightTimerRef.current = setTimeout(() => setSpotlightActive(false), durationMs);
  };

  useEffect(() => {
    return () => {
      if (shakeTimerRef.current) clearTimeout(shakeTimerRef.current);
      if (spotlightTimerRef.current) clearTimeout(spotlightTimerRef.current);
      if (bustBannerTimerRef.current) clearTimeout(bustBannerTimerRef.current);
      if (slowrollTimerRef.current) clearTimeout(slowrollTimerRef.current);
      for (const t of flightTimersRef.current) window.clearTimeout(t);
    };
  }, []);

  const fireCutin = (ev: DramaticCutinEvent | null) => {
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
  };

  const enqueueFlights = (items: Omit<FlightItem, 'id'>[], ttlMs = 760) => {
    if (fxLevel === 'off' || items.length === 0) return;
    const stamped = items.map((it) => {
      flightSeqRef.current += 1;
      return { ...it, id: `bj-fl-${flightSeqRef.current}` };
    });
    setFlights((prev) => [...prev.slice(-16), ...stamped]);
    const idSet = new Set(stamped.map((s) => s.id));
    const tid = window.setTimeout(() => {
      setFlights((prev) => prev.filter((f) => !idSet.has(f.id)));
    }, ttlMs);
    flightTimersRef.current.push(tid);
  };

  useEffect(() => {
    setBetAmount((prev) => {
      const clamped = Math.max(minBet, Math.min(maxMyBet, prev || minBet));
      return clamped;
    });
  }, [minBet, maxMyBet, snapshot.handNumber]);

  // Spotlight + heartbeat when dealer hole card flips open
  useEffect(() => {
    const prev = prevSnapRef.current;
    if (prev && !prev.dealerHoleRevealed && snapshot.dealerHoleRevealed && snapshot.dealerCards.length >= 2) {
      triggerSpotlight(1450, true);
    }
    if (prev && snapshot.handNumber > prev.handNumber) {
      setBustBanner(null);
    }
  }, [snapshot.dealerHoleRevealed, snapshot.dealerCards.length, snapshot.handNumber]);

  useEffect(() => {
    const prev = prevSnapRef.current;
    prevSnapRef.current = snapshot;
    const ev = snapshot.lastSoundEvent;
    if (!ev || ev.seq <= lastSoundSeqRef.current) return;
    lastSoundSeqRef.current = ev.seq;

    const activeSeatIdx = snapshot.currentTurnIndex >= 0 ? snapshot.currentTurnIndex : snapshot.youSeatIndex;
    const activeCount = Math.max(1, snapshot.seats.length);
    const activePan =
      activeSeatIdx >= 0
        ? screenXToPan(((activeSeatIdx % 3) + 0.5) * (100 / Math.min(3, activeCount)))
        : 0;

    if (ev.kind === 'bet') {
      pokerSound.playChipBet(false, activePan);
      const clink = getPotClinkIntensity(betAmount, minBet);
      pokerSound.playLayeredPotChips(clink.count, clink.heavy, activePan);
      enqueueFlights(
        [{ kind: 'chip', fromX: 50, fromY: 84, toX: 50, toY: 32, durationMs: 360, color: '#D4AF37' }],
        460
      );
    } else if (ev.kind === 'deal') {
      pokerSound.playCardDeal(0, -0.2);
      pokerSound.playCardDeal(1, 0.2);
      const seatCount = Math.max(1, snapshot.seats.filter(Boolean).length);
      const dealItems: Omit<FlightItem, 'id'>[] = [];
      for (let i = 0; i < Math.min(seatCount, 5); i++) {
        dealItems.push({
          kind: 'card',
          fromX: getDealerShoeOrigin('playing').x,
          fromY: getDealerShoeOrigin('playing').y,
          toX: 18 + (i * 64) / Math.max(1, Math.min(seatCount, 5) - 1 || 1),
          toY: 64,
          delayMs: i * 65,
          durationMs: 360,
        });
      }
      enqueueFlights(dealItems, 760);
    } else if (ev.kind === 'hit') {
      pokerSound.playCardFlip(0, activePan);
      pokerSound.playCardSlap(false, activePan);
      setBurstCue({ key: ev.seq, label: '히트!', tone: 'emerald' });
    } else if (ev.kind === 'stand') {
      pokerSound.playCheck(activePan);
    } else if (ev.kind === 'double') {
      pokerSound.playAllIn(activePan);
      pokerSound.playCardSlam(1, true);
      pokerSound.playLayeredPotChips(6, true, activePan);
      setBurstCue({ key: ev.seq, label: '더블 다운 ×2!', tone: 'gold', heavy: true });
      enqueueFlights(
        [
          { kind: 'chip', fromX: 46, fromY: 84, toX: 50, toY: 32, durationMs: 360, color: '#F59E0B' },
          { kind: 'chip', fromX: 50, fromY: 84, toX: 50, toY: 32, delayMs: 45, durationMs: 360, color: '#FACC15' },
          { kind: 'chip', fromX: 54, fromY: 84, toX: 50, toY: 32, delayMs: 90, durationMs: 360, color: '#F59E0B' },
        ],
        620
      );
    } else if (ev.kind === 'blackjack') {
      pokerSound.playScoreChime(true);
      pokerSound.playWinFanfare();
      pokerSound.speakVoice('blackjack', false);
      setBurstCue({ key: ev.seq, label: 'BLACKJACK 21!', tone: 'gold', heavy: true });
      const bjSeat = snapshot.seats.find((s) =>
        s?.hands.some((h) => h.outcome === 'BLACKJACK' || evaluateBlackjackHand(h.cards, s.hands.length === 1).isBlackjack)
      );
      fireCutin(resolveBlackjackCutin({ id: `bj-nat-${ev.seq}`, kind: 'blackjack', actorName: bjSeat?.name }));
    } else if (ev.kind === 'bust') {
      pokerSound.playBlackjackBust();
      pokerSound.speakVoice('bust', false);
      // Identify which seat (or dealer) newly busted so the label never misleads or covers dealer stand area
      let bustedName = '';
      if (snapshot.dealerEval?.isBust && !prev?.dealerEval?.isBust) {
        bustedName = '딜러';
      } else {
        for (let i = 0; i < snapshot.seats.length; i++) {
          const s = snapshot.seats[i];
          const ps = prev?.seats[i];
          if (!s) continue;
          const newlyBusted = s.hands.some((h, hIdx) => {
            const evNow = evaluateBlackjackHand(h.cards, s.hands.length === 1);
            const prevH = ps?.hands[hIdx];
            const evPrev = prevH ? evaluateBlackjackHand(prevH.cards, (ps?.hands.length ?? 1) === 1) : null;
            return (h.outcome === 'BUST' || evNow.isBust) && !(prevH?.outcome === 'BUST' || evPrev?.isBust);
          });
          if (newlyBusted) {
            bustedName = s.name;
            break;
          }
        }
        if (!bustedName && snapshot.dealerEval?.isBust) {
          bustedName = '딜러';
        }
      }
      const label = bustedName ? `${bustedName} 버스트!` : '버스트!';
      setBustBanner(label);
      if (bustBannerTimerRef.current) clearTimeout(bustBannerTimerRef.current);
      bustBannerTimerRef.current = setTimeout(() => setBustBanner(null), 2600);
      fireCutin(resolveBlackjackCutin({ id: `bj-bust-${ev.seq}`, kind: 'bust', actorName: bustedName || undefined }));
    } else if (ev.kind === 'win') {
      pokerSound.playWinFanfare();
      pokerSound.playLayeredPotChips(6, true, 0);
      setBurstCue({ key: ev.seq, label: '라운드 정산 승리!', tone: 'gold', heavy: true });
      const me = snapshot.youSeatIndex >= 0 ? snapshot.seats[snapshot.youSeatIndex] : null;
      const doubleWon = Boolean(me?.hands.some((h) => h.doubled && (h.outcome === 'WIN' || h.outcome === 'BLACKJACK')));
      enqueueFlights(
        Array.from({ length: 6 }).map((_, k) => ({
          kind: 'chip' as const,
          fromX: 46 + k * 1.6,
          fromY: 26,
          toX: 50,
          toY: 72,
          delayMs: k * 55,
          durationMs: 490,
          color: k % 2 === 0 ? '#FACC15' : '#10B981',
        })),
        960
      );
      if (doubleWon) {
        if (slowrollTimerRef.current) clearTimeout(slowrollTimerRef.current);
        const delayMs = fxLevel === 'off' ? 0 : 420;
        slowrollTimerRef.current = setTimeout(() => {
          fireCutin(
            resolveBlackjackCutin({
              id: `bj-dbl-${ev.seq}`,
              kind: 'double_win',
              amount: me?.netDelta ?? 0,
            })
          );
        }, delayMs);
      }
    } else if (ev.kind === 'push' || ev.kind === 'lose') {
      pokerSound.playChipSweep();
    }
  }, [snapshot]);

  const isHost = snapshot.hostId === snapshot.youPlayerId;
  const activeSeatsCount = useMemo(
    () => snapshot.seats.filter((s) => Boolean(s)).length,
    [snapshot.seats]
  );
  const [heroCardsRevealed, setHeroCardsRevealed] = useState<Record<number, boolean>>({});
  const reducedMotion = usePrefersReducedMotion();
  const fxEnabled = fxLevel !== 'off' && !reducedMotion;
  const shuffleActive = useRiffleShuffle(snapshot.handNumber, fxEnabled);
  const seatAnchor = useCallback((seatIndex: number) => {
    const cols = Math.min(3, Math.max(1, snapshot.seats.length));
    const col = seatIndex % cols;
    const row = Math.floor(seatIndex / cols);
    return { x: 18 + col * (64 / Math.max(1, cols - 1 || 1)), y: 62 + row * 16 };
  }, [snapshot.seats.length]);
  const winnerIds = snapshot.seats
    .filter((s) => s?.hands.some((h) => h.outcome === 'WIN' || h.outcome === 'BLACKJACK'))
    .map((s) => s!.playerId);
  const participantIds = snapshot.seats.filter((s): s is NonNullable<typeof s> => Boolean(s)).map((s) => s.playerId);
  const streaks = useWinStreaks(snapshot.handNumber, snapshot.phase === 'ROUND_END', winnerIds, participantIds);
  const heroWon =
    snapshot.phase === 'ROUND_END' &&
    Boolean(mySeat?.hands.some((h) => h.outcome === 'WIN' || h.outcome === 'BLACKJACK'));
  const tipVisible = useDealerTipOffer(heroWon, snapshot.handNumber);
  const heroBlackjack = Boolean(mySeat?.hands.some((h) => h.outcome === 'BLACKJACK' || h.isBlackjack));
  const moneyRainKey = useBigHandFinisher(
    snapshot.phase === 'ROUND_END' ? snapshot.handNumber : null,
    heroBlackjack ? '블랙잭' : mySeat?.hands[0]?.outcome ?? null,
    { blackjack: heroBlackjack }
  );
  const { throws, shakenSeat } = useIncomingThrows(lastThrow);
  const heroInitialRevealed =
    snapshot.phase === 'WAITING' ||
    snapshot.phase === 'BETTING' ||
    snapshot.phase === 'ROUND_END' ||
    Boolean(heroCardsRevealed[0] && heroCardsRevealed[1]);

  useEffect(() => {
    setHeroCardsRevealed({});
  }, [snapshot.handNumber]);

  const isMyBettingTurn =
    snapshot.phase === 'BETTING' &&
    Boolean(mySeat && mySeat.inRound && !mySeat.betConfirmed && mySeat.chips > 0);
  const isMyPlayTurn =
    snapshot.phase === 'PLAYING' &&
    snapshot.youSeatIndex >= 0 &&
    snapshot.currentTurnIndex === snapshot.youSeatIndex;

  const myHandHint = useMemo(() => {
    if (!mySeat || mySeat.hands.length === 0) return null;
    const h = mySeat.hands[mySeat.activeHandIndex] ?? mySeat.hands[0];
    if (!h) return null;
    if (!heroInitialRevealed) return '카드 확인 중...';
    return evaluateBlackjackHand(h.cards, mySeat.hands.length === 1).labelKo;
  }, [mySeat, heroInitialRevealed]);

  const betPresets = useMemo(() => {
    const raw = [minBet, minBet * 2, minBet * 5, minBet * 10];
    return [...new Set(raw.map((v) => Math.min(maxMyBet, v)).filter((v) => v >= minBet || v === maxMyBet))];
  }, [minBet, maxMyBet]);

  const handleSendChatSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = chatText.trim();
    if (!clean) return;
    onSendChat(clean);
    setChatText('');
  };

  const handleFeltPointerUp = (e: React.PointerEvent<HTMLElement>) => {
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, input, textarea, [data-bj-hero-cards="true"]')) return;
    const now = Date.now();
    if (detectDoubleTap(lastTapRef.current, e.clientX, e.clientY, now)) {
      lastTapRef.current = null;
      if (isMyPlayTurn && snapshot.canHit) {
        const rect = e.currentTarget.getBoundingClientRect();
        pokerSound.unlock();
        pokerSound.playTableKnock(0);
        spawnRippleAndToast(e.clientX, e.clientY, rect, '톡톡 · 히트!');
        pokerSound.speakVoice('hit', true);
        onAction('HIT');
      }
      return;
    }
    lastTapRef.current = { x: e.clientX, y: e.clientY, timeMs: now };
  };

  return (
    <div className={`relative flex h-[100dvh] w-full overflow-hidden bg-[#040B08] text-[#F5F2EB] select-none ${shakeActive ? 'animate-screen-shake' : ''}`}>
      <DramaticOverlay event={cutinEvent} onComplete={() => setCutinEvent(null)} />
      <ShowdownSpotlightOverlay active={spotlightActive} />
      <ImpactFlashOverlay flashKey={flashState.key} tone={flashState.tone} />
      {/* Main Table Stage */}
      <div className="relative flex flex-1 min-w-0 flex-col justify-between overflow-hidden">
        <TableMotionLayer flights={flights} />
        <RiffleShuffleOverlay active={shuffleActive} />
        <ThrowFlightLayer throws={throws} getAnchor={seatAnchor} />
        <MoneyRainCanvas burstKey={moneyRainKey} />
        <DealerTipButton visible={tipVisible} />
        <TurnSpotlight
          xPct={50}
          yPct={snapshot.phase === 'DEALER_TURN' ? 24 : 70}
          active={snapshot.phase === 'PLAYING' || snapshot.phase === 'DEALER_TURN'}
        />
        {/* Casino Blackjack Felt Backdrop */}
        <div className="pointer-events-none absolute inset-0">
          <img
            src="/src/assets/images/blackjack_felt_table_1797466304094.jpg"
            alt="블랙잭 카지노 테이블"
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover object-center opacity-50"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#040D09]/85 via-[#071F15]/60 to-[#040B08]/95" />
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(212,175,55,0.12),transparent_65%)]" />
          <PhysicalFeltLayers variant="blackjack" />
        </div>

        {/* Top Header */}
        <header className="relative z-20 flex items-center justify-between gap-2 border-b border-[#D4AF37]/20 bg-[#05110C]/85 px-3 py-2 sm:px-5 backdrop-blur-md">
          <div className="flex items-center gap-2 min-w-0">
            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-[#D4AF37]/40 bg-[#12261D] px-2.5 py-1 text-xs font-extrabold text-[#F5E0A3] whitespace-nowrap">
              <span>🂡</span>
              <span>블랙잭</span>
            </span>
            <div className="hidden min-[480px]:block min-w-0">
              <div className="truncate text-xs sm:text-sm font-bold text-white">{snapshot.roomName}</div>
              <div className="text-[10px] sm:text-[11px] text-[#9AA8A0] tabular-nums truncate">
                방 #{snapshot.roomId} · R{snapshot.handNumber} · 최소베팅 {snapshot.ante.toLocaleString()}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {isHost && (snapshot.phase === 'WAITING' || snapshot.phase === 'ROUND_END') && (
              <button
                type="button"
                onClick={snapshot.phase === 'WAITING' ? onStartGame : onNextHand}
                disabled={activeSeatsCount === 0}
                className="inline-flex items-center gap-1 rounded-lg bg-[#D4AF37] px-3 py-1.5 text-xs font-extrabold text-[#09120E] hover:bg-[#E2BE4C] disabled:opacity-45 whitespace-nowrap shadow-md"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                <span>{snapshot.phase === 'WAITING' ? '게임 시작' : '다음 라운드'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setDrawerOpen((v) => !v)}
              aria-label="채팅 및 로그"
              className="rounded-lg border border-white/15 bg-[#0C1D16] p-2 text-[#D4DDD8] hover:border-[#D4AF37]/50 hover:text-white"
            >
              <MessageSquare className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onOpenRankings}
              aria-label="블랙잭 규칙 보기"
              className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-[#0C1D16] px-2.5 py-2 text-xs font-semibold text-[#F5E0A3] hover:border-[#D4AF37]/50"
            >
              <BookOpen className="h-4 w-4" />
              <span className="hidden sm:inline">규칙</span>
            </button>
            <FxToggleButton tone="emerald" />
            <LoungeAudioToggle muted={muted} tone="emerald" />
            <AudioControlButton muted={muted} onToggleMuted={onToggleMuted} tone="emerald" />
            <button
              type="button"
              onClick={onOpenSettings}
              aria-label="테이블 설정"
              className="rounded-lg border border-white/15 bg-[#0C1D16] p-2 text-[#D4DDD8] hover:border-[#D4AF37]/50"
            >
              <Settings className="h-4 w-4" />
            </button>
            <TableHeaderExit
              onLeave={onLeaveRoom}
              seated={snapshot.youSeatIndex >= 0}
              handInProgress={isHandActivelyInProgress('blackjack', snapshot.phase)}
              tone="emerald"
            />
          </div>
        </header>

        {/* Table Center Content */}
        <main
          onPointerUp={handleFeltPointerUp}
          className="relative z-10 flex flex-1 flex-col items-center justify-between overflow-y-auto px-3 py-3 sm:px-6 sm:py-4"
        >
          <TableRippleLayer ripples={ripples} />
          <GestureToast message={gestureToast?.text ?? null} toastKey={gestureToast?.key ?? 0} />
          <GestureTipBadge
            text="팁: 빈 테이블 두 번 탭 = 히트 · 카드 스와이프 = 스탠드"
            className="!static !left-auto !top-auto !translate-x-0 shrink-0 mb-2 max-w-full whitespace-normal text-center"
          />

          {/* Dedicated Top-Center Bust Banner (never overlaps dealer stand area) */}
          {bustBanner && (
            <div
              data-bj-bust-banner="true"
              className="pointer-events-none mb-2 rounded-lg border border-rose-400/75 bg-[#3A0C14]/95 px-4 py-1 text-center text-xs sm:text-sm font-black text-rose-100 shadow-lg"
            >
              {bustBanner} 💥
            </div>
          )}

          {/* Status Banner */}
          {snapshot.lastEventBanner && (
            <div className="mb-2 rounded-lg border border-[#D4AF37]/35 bg-[#091B13]/90 px-4 py-1.5 text-center text-xs sm:text-sm font-bold text-[#F5E0A3] shadow-lg">
              {snapshot.lastEventBanner}
            </div>
          )}

          {/* House Dealer Zone */}
          <section
            aria-label="딜러 영역"
            className={`relative flex w-full max-w-xl flex-col items-center rounded-2xl border border-[#D4AF37]/30 bg-[#071912]/80 px-4 py-3 sm:py-4 shadow-2xl ${
              spotlightActive && fxLevel === 'high' ? 'felt-spotlight-zoom' : ''
            }`}
          >
            {burstCue && (
              <ImpactBurst
                burstKey={burstCue.key}
                label={burstCue.label}
                tone={burstCue.tone}
                heavy={burstCue.heavy}
                labelClassName="-top-14 sm:-top-11"
              />
            )}
            <BlackjackPeekCue
              active={shouldBlackjackDealerPeek(snapshot.dealerCards[0]?.rank, snapshot.dealerHoleRevealed)}
            />

            <div className="flex flex-wrap items-center justify-center gap-2 text-[11px] font-bold tracking-[0.16em] text-[#D4AF37] uppercase">
              <DealerShoe variant="playing" placement="inline" />
              <span>ROYAL DEALER · 17 스탠드</span>
              {snapshot.dealerEval && (
                <span
                  className={`rounded-md px-2 py-0.5 text-xs font-extrabold tracking-normal ${
                    snapshot.dealerEval.isBust
                      ? 'bg-rose-500/25 text-rose-200 border border-rose-400/50'
                      : snapshot.dealerEval.isBlackjack
                        ? 'bg-amber-400/25 text-[#FFF4D2] border border-[#F5E0A3]'
                        : 'bg-[#133325] text-emerald-200 border border-emerald-400/40'
                  }`}
                >
                  {snapshot.dealerEval.labelKo}
                </span>
              )}
            </div>

            <div className="mt-2.5 flex min-h-[88px] sm:min-h-[104px] items-center justify-center gap-2 sm:gap-2.5">
              {snapshot.dealerCards.length === 0 ? (
                <div className="flex items-center gap-2 text-xs text-[#8D9C94]">
                  <div className="h-[80px] w-[58px] rounded-lg border border-dashed border-[#D4AF37]/35 bg-[#091F16]/60" />
                  <div className="h-[80px] w-[58px] rounded-lg border border-dashed border-[#D4AF37]/35 bg-[#091F16]/60" />
                </div>
              ) : (
                snapshot.dealerCards.map((c, idx) => (
                  <FlipCard3D
                    key={`dealer-${snapshot.handNumber}-${idx}-${c ? `${c.rank}-${c.suit}` : 'hole'}`}
                    card={c}
                    faceDown={!c}
                    size="md"
                    fourColor={fourColor}
                    flipKey={c ? `d-${snapshot.handNumber}-${idx}-${c.rank}-${c.suit}` : undefined}
                    delayMs={snapshot.dealerHoleRevealed && idx === 1 ? 450 : idx * 90}
                  />
                ))
              )}
            </div>
          </section>

          {/* Player Seats Grid */}
          <section
            aria-label="플레이어 좌석"
            className="mt-3 grid w-full max-w-5xl grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3"
          >
            {snapshot.seats.map((seat, seatIdx) => {
              if (!seat) {
                return (
                  <div
                    key={`empty-${seatIdx}`}
                    className="flex min-h-[118px] flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-white/15 bg-[#07150F]/60 p-3 text-center"
                  >
                    <span className="text-xs font-medium text-[#7D8C84]">좌석 #{seatIdx + 1} 비어 있음</span>
                    <div className="flex items-center gap-2">
                      {snapshot.youSeatIndex < 0 && (
                        <button
                          type="button"
                          onClick={() => onSitDown(seatIdx)}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#D4AF37] px-3 py-1.5 text-xs font-bold text-[#09120E] hover:bg-[#E2BE4C]"
                        >
                          <UserPlus className="h-3.5 w-3.5" />
                          <span>앉기</span>
                        </button>
                      )}
                      {isHost && (
                        <button
                          type="button"
                          onClick={() => onAddBot(seatIdx)}
                          className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-[#10241B] px-3 py-1.5 text-xs font-semibold text-[#D4DDD8] hover:border-[#D4AF37]/45"
                        >
                          <Bot className="h-3.5 w-3.5" />
                          <span>AI 추가</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              }

              const isMe = seatIdx === snapshot.youSeatIndex;
              const seatReaction = reactions[seatIdx];

              return (
                <OnFireAura key={seat.playerId} streak={streaks[seat.playerId] ?? 0}>
                <ThrowTargetButton
                  enabled={Boolean(!isMe && snapshot.youSeatIndex >= 0 && onThrowProp)}
                  seatIndex={seatIdx}
                  shaken={shakenSeat === seatIdx}
                  onThrow={(target, propId) => onThrowProp?.(target, propId)}
                >
                <div
                  className={`relative flex flex-col justify-between rounded-2xl border p-3 transition-all ${
                    seat.isTurn
                      ? 'border-[#F5E0A3] bg-gradient-to-b from-[#133325]/95 to-[#091B13]/95 ring-2 ring-[#D4AF37]/70 shadow-[0_0_24px_rgba(212,175,55,0.28)]'
                      : isMe
                        ? 'border-emerald-400/45 bg-[#0A2017]/90'
                        : 'border-white/12 bg-[#081711]/88'
                  }`}
                >
                  {seatReaction && (
                    <div className="pointer-events-none absolute -top-3 right-3 z-30 rounded-full border border-[#D4AF37]/60 bg-[#1B1206] px-2.5 py-0.5 text-[11px] font-bold text-[#FFF4D2] shadow-lg">
                      {seatReaction.text}
                    </div>
                  )}

                  {/* Seat Header */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="truncate text-xs sm:text-sm font-bold text-white">
                        {seat.name}
                        {isMe ? ' (나)' : ''}
                      </span>
                      {seat.isBot && (
                        <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-semibold text-[#C4CEC8]">
                          AI
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {isMe && seat.chips > 0 && (
                        <ChipTrickStack enabled={!isMyPlayTurn && !isMyBettingTurn} pan={0} />
                      )}
                      <SeatChipTower chips={seat.chips} baseUnit={Math.max(10, snapshot.ante)} compact />
                      <span className="font-mono-num text-xs font-extrabold text-[#F5E0A3]">
                        {seat.chips.toLocaleString()}
                      </span>
                      {isHost && seat.isBot && snapshot.phase === 'WAITING' && (
                        <button
                          type="button"
                          onClick={() => onRemoveBot(seatIdx)}
                          aria-label={`${seat.name} 제거`}
                          className="rounded p-1 text-[#9AA8A0] hover:bg-rose-500/20 hover:text-rose-200"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Seat Hands */}
                  <div className="mt-2.5 space-y-2">
                    {seat.hands.length === 0 ? (
                      <div className="flex h-[74px] items-center justify-center rounded-xl border border-white/10 bg-[#05100C]/65 text-xs text-[#9AA8A0]">
                        {snapshot.phase === 'BETTING'
                          ? seat.betConfirmed
                            ? `베팅 확정: ${seat.pendingBet.toLocaleString()}`
                            : '베팅 선택 중...'
                          : seat.lastActionText ?? '대기 중'}
                      </div>
                    ) : (
                      <div className={`grid gap-2 ${seat.hands.length > 1 ? 'grid-cols-2' : 'grid-cols-1'}`}>
                        {seat.hands.map((hand: BlackjackHand, hIdx: number) => {
                          const ev = evaluateBlackjackHand(hand.cards, seat.hands.length === 1);
                          const badge = outcomeBadge(hand.outcome);
                          const activeHand = seat.isTurn && seat.activeHandIndex === hIdx;
                          return (
                            <div
                              key={hIdx}
                              className={`rounded-xl border p-2 ${
                                activeHand
                                  ? 'border-[#F5E0A3] bg-[#163829]/80'
                                  : 'border-white/10 bg-[#05110C]/75'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-1 text-[10px] mb-1.5">
                                <span className="font-mono-num font-bold text-[#D4AF37]">
                                  베팅 {hand.bet.toLocaleString()}
                                  {hand.doubled ? ' · ×2' : ''}
                                  {seat.hands.length > 1 ? ` · 핸드 ${hIdx + 1}` : ''}
                                </span>
                                <span
                                  className={`rounded px-1.5 py-0.5 font-extrabold ${
                                    ev.isBust
                                      ? 'bg-rose-500/25 text-rose-200'
                                      : ev.isBlackjack
                                        ? 'bg-amber-400/25 text-[#FFF4D2]'
                                        : 'bg-emerald-500/20 text-emerald-200'
                                  }`}
                                >
                                  {isMe && hIdx === 0 && !heroInitialRevealed ? '확인 중' : ev.labelKo}
                                </span>
                              </div>
                              <div
                                data-bj-hero-cards={isMe ? 'true' : undefined}
                                data-bj-split={seat.hands.length > 1 ? 'true' : undefined}
                                data-bj-double={hand.doubled ? 'true' : undefined}
                                onPointerDown={
                                  isMe && activeHand && snapshot.canStand
                                    ? (e) => {
                                        cardSwipeRef.current = {
                                          x: e.clientX,
                                          y: e.clientY,
                                          timeMs: Date.now(),
                                        };
                                      }
                                    : undefined
                                }
                                onPointerUp={
                                  isMe && activeHand && snapshot.canStand
                                    ? (e) => {
                                        const start = cardSwipeRef.current;
                                        cardSwipeRef.current = null;
                                        if (!start) return;
                                        const dx = e.clientX - start.x;
                                        const dy = e.clientY - start.y;
                                        const dt = Date.now() - start.timeMs;
                                        if (detectHorizontalSwipe(dx, dy, dt)) {
                                          const rect = e.currentTarget.getBoundingClientRect();
                                          pokerSound.unlock();
                                          pokerSound.playCheck(0);
                                          spawnRippleAndToast(e.clientX, e.clientY, rect, '스윽 · 스탠드!');
                                          pokerSound.speakVoice('stand', true);
                                          onAction('STAND');
                                        }
                                      }
                                    : undefined
                                }
                                className={`flex items-center -space-x-2.5 overflow-visible py-0.5 ${
                                  isMe && activeHand && snapshot.canStand ? 'touch-pan-y cursor-grab' : ''
                                }`}
                              >
                                {hand.cards.map((card, cIdx) => {
                                  const squeezeHero =
                                    isMe &&
                                    hIdx === 0 &&
                                    cIdx < 2 &&
                                    snapshot.phase !== 'WAITING' &&
                                    snapshot.phase !== 'BETTING' &&
                                    snapshot.phase !== 'ROUND_END';
                                  if (squeezeHero) {
                                    return (
                                      <SqueezePlayingCard
                                        key={`s-${seatIdx}-h-${hIdx}-c-${cIdx}-${card.rank}-${card.suit}`}
                                        card={card}
                                        size="sm"
                                        fourColor={fourColor}
                                        revealed={Boolean(heroCardsRevealed[cIdx])}
                                        onRevealChange={(val) =>
                                          setHeroCardsRevealed((prev) => ({ ...prev, [cIdx]: val }))
                                        }
                                        showHint={cIdx === 1 && !heroCardsRevealed[cIdx]}
                                        hintText="↑ 쪼기 · 탭"
                                        resetKey={`bj-${snapshot.handNumber}-${cIdx}`}
                                      />
                                    );
                                  }
                                  return (
                                    <FlipCard3D
                                      key={`s-${seatIdx}-h-${hIdx}-c-${cIdx}-${card.rank}-${card.suit}`}
                                      card={card}
                                      size="sm"
                                      fourColor={fourColor}
                                      flipKey={`${snapshot.handNumber}-${seatIdx}-${hIdx}-${cIdx}-${card.rank}-${card.suit}`}
                                      delayMs={cIdx * 65}
                                    />
                                  );
                                })}
                              </div>
                              {badge && !(isMe && hIdx === 0 && !heroInitialRevealed) && (
                                <div className={`mt-1.5 rounded border px-2 py-0.5 text-center text-[10px] font-extrabold ${badge.cls}`}>
                                  {badge.text}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Footer Delta / Action Label */}
                  <div className="mt-2 flex items-center justify-between gap-2 text-[11px]">
                    <span className="truncate text-[#BCC7C1]">{seat.lastActionText ?? '준비 완료'}</span>
                    {snapshot.phase === 'ROUND_END' && seat.inRound && (
                      <span
                        className={`font-mono-num font-extrabold ${
                          seat.netDelta > 0
                            ? 'text-emerald-300'
                            : seat.netDelta < 0
                              ? 'text-rose-300'
                              : 'text-[#C4CEC8]'
                        }`}
                      >
                        {seat.netDelta >= 0 ? `+${seat.netDelta.toLocaleString()}` : seat.netDelta.toLocaleString()}
                      </span>
                    )}
                  </div>
                </div>
                </ThrowTargetButton>
                </OnFireAura>
              );
            })}
          </section>
        </main>

        {/* Bottom Interactive Action Dock (fixed height prevents layout jump) */}
        <footer className="relative z-20 flex h-[156px] sm:h-[82px] shrink-0 items-center overflow-hidden border-t border-[#D4AF37]/25 bg-[#06130E]/94 px-3 py-2.5 sm:px-5 backdrop-blur-md">
          <div className="w-full">
          {snapshot.paused ? (
            <div className="flex items-center justify-center gap-2 py-2 text-xs sm:text-sm font-bold text-amber-200">
              <Pause className="h-4 w-4" />
              <span>방장이 게임을 일시정지했습니다.</span>
            </div>
          ) : isMyBettingTurn ? (
            <div className="mx-auto flex max-w-3xl flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs font-bold text-[#F5E0A3] mr-1">베팅액:</span>
                {betPresets.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => {
                      pokerSound.playChipClick();
                      setBetAmount(preset);
                    }}
                    className={`min-h-[38px] rounded-lg border px-2.5 py-1.5 text-xs font-mono-num font-bold transition-all ${
                      betAmount === preset
                        ? 'border-[#F5E0A3] bg-[#D4AF37]/25 text-[#FFF4D2]'
                        : 'border-white/15 bg-[#0C1E17] text-[#C4CEC8] hover:border-[#D4AF37]/50'
                    }`}
                  >
                    {preset.toLocaleString()}
                  </button>
                ))}
                <BetAmountInput
                  value={betAmount}
                  min={minBet}
                  max={maxMyBet}
                  onCommit={setBetAmount}
                  ariaLabel="직접 베팅 금액"
                  className="w-24 rounded-lg border border-white/15 bg-[#050E0A] px-2.5 py-1.5 text-xs font-mono-num font-bold text-[#F5E0A3] focus:border-[#D4AF37] focus:outline-none"
                />
              </div>
              <button
                type="button"
                data-bj-confirm-bet="true"
                onClick={() => {
                  const input = document.querySelector('[data-bet-amount-input="true"]') as HTMLInputElement | null;
                  const amount = input
                    ? Math.max(minBet, Math.min(maxMyBet, Number(input.value) || minBet))
                    : betAmount;
                  setBetAmount(amount);
                  onConfirmBet(amount);
                }}
                className="min-h-[44px] rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#F0CD63] px-5 py-2.5 text-sm font-extrabold text-[#09120E] shadow-lg hover:brightness-110 active:scale-95 transition-all whitespace-nowrap"
              >
                베팅 확정 ({betAmount.toLocaleString()})
              </button>
            </div>
          ) : isMyPlayTurn ? (
            <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                data-bj-action="HIT"
                disabled={!snapshot.canHit}
                onClick={() => {
                  pokerSound.unlock();
                  pokerSound.speakVoice('hit', true);
                  onAction('HIT');
                }}
                className="min-h-[44px] flex-1 min-w-[92px] rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-extrabold text-[#042114] shadow-lg hover:bg-emerald-400 active:scale-95 disabled:opacity-40"
              >
                히트 (1장 더)
              </button>
              <button
                type="button"
                data-bj-action="STAND"
                disabled={!snapshot.canStand}
                onClick={() => {
                  pokerSound.unlock();
                  pokerSound.speakVoice('stand', true);
                  onAction('STAND');
                }}
                className="min-h-[44px] flex-1 min-w-[92px] rounded-xl border border-amber-300/60 bg-[#2A1D08] px-4 py-2.5 text-sm font-extrabold text-[#FFF4D2] shadow-lg hover:bg-[#3A280A] active:scale-95 disabled:opacity-40"
              >
                스탠드 (멈춤)
              </button>
              <button
                type="button"
                data-bj-action="DOUBLE"
                disabled={!snapshot.canDouble}
                onClick={() => onAction('DOUBLE')}
                className="min-h-[44px] flex-1 min-w-[92px] rounded-xl border border-[#D4AF37] bg-[#D4AF37]/20 px-4 py-2.5 text-sm font-extrabold text-[#F5E0A3] hover:bg-[#D4AF37]/30 active:scale-95 disabled:opacity-35"
              >
                더블 다운 (×2)
              </button>
              <button
                type="button"
                data-bj-action="SPLIT"
                disabled={!snapshot.canSplit}
                onClick={() => onAction('SPLIT')}
                className="min-h-[44px] flex-1 min-w-[92px] rounded-xl border border-sky-400/50 bg-sky-950/50 px-4 py-2.5 text-sm font-extrabold text-sky-200 hover:bg-sky-900/60 active:scale-95 disabled:opacity-35"
              >
                스플릿 (분할)
              </button>
            </div>
          ) : (
            <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {QUICK_REACTIONS.map((txt) => (
                  <button
                    key={txt}
                    type="button"
                    onClick={() => onSendReaction(txt)}
                    className="rounded-lg border border-white/12 bg-[#0D2118] px-2.5 py-1.5 text-[11px] font-semibold text-[#D4DDD8] hover:border-[#D4AF37]/45"
                  >
                    {txt}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2">
                {mySeat && mySeat.chips <= 0 && (
                  <button
                    type="button"
                    onClick={onRebuy}
                    className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/60 bg-emerald-500/20 px-3 py-2 text-xs font-bold text-emerald-200 hover:bg-emerald-500/30"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>칩 충전</span>
                  </button>
                )}
                {isHost && (snapshot.phase === 'WAITING' || snapshot.phase === 'ROUND_END') && (
                  <button
                    type="button"
                    onClick={snapshot.phase === 'WAITING' ? onStartGame : onNextHand}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#D4AF37] px-4 py-2.5 text-xs sm:text-sm font-extrabold text-[#09120E] hover:bg-[#E2BE4C]"
                  >
                    <RefreshCw className="h-4 w-4" />
                    <span>{snapshot.phase === 'WAITING' ? '게임 시작' : '다음 라운드'}</span>
                  </button>
                )}
              </div>
            </div>
          )}
          </div>
        </footer>

        {/* Slide-Out Chat & Log Drawer */}
        {drawerOpen && (
          <aside className="absolute right-0 top-12 bottom-16 z-30 flex w-72 sm:w-80 flex-col border-l border-[#D4AF37]/30 bg-[#07150F]/96 shadow-2xl backdrop-blur-md">
            <div className="flex items-center justify-between border-b border-white/10 px-3 py-2">
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => setDrawerTab('chat')}
                  className={`rounded-md px-2.5 py-1 text-xs font-bold ${
                    drawerTab === 'chat' ? 'bg-[#D4AF37] text-[#09120E]' : 'text-[#9AA8A0]'
                  }`}
                >
                  채팅
                </button>
                <button
                  type="button"
                  onClick={() => setDrawerTab('log')}
                  className={`rounded-md px-2.5 py-1 text-xs font-bold ${
                    drawerTab === 'log' ? 'bg-[#D4AF37] text-[#09120E]' : 'text-[#9AA8A0]'
                  }`}
                >
                  진행 로그
                </button>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="창 닫기"
                className="rounded p-1 text-[#9AA8A0] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-3 space-y-2 text-xs">
              {drawerTab === 'chat'
                ? snapshot.chatMessages.map((m) => (
                    <div key={m.id} className="rounded-lg bg-white/5 px-2.5 py-1.5">
                      <span className="font-bold text-[#F5E0A3]">{m.playerName}: </span>
                      <span className="text-[#E6EDE9]">{m.text}</span>
                    </div>
                  ))
                : snapshot.handLogs.map((l) => (
                    <div key={l.id} className="text-[11px] text-[#BCC7C1] border-b border-white/5 pb-1">
                      {l.text}
                    </div>
                  ))}
            </div>
            {drawerTab === 'chat' && (
              <form onSubmit={handleSendChatSubmit} className="flex gap-1.5 border-t border-white/10 p-2.5">
                <input
                  type="text"
                  value={chatText}
                  onChange={(e) => setChatText(e.target.value)}
                  placeholder="메시지 입력..."
                  className="flex-1 min-w-0 rounded-lg border border-white/15 bg-[#050E0A] px-2.5 py-1.5 text-xs text-white focus:border-[#D4AF37] focus:outline-none"
                />
                <button
                  type="submit"
                  aria-label="전송"
                  className="rounded-lg bg-[#D4AF37] px-2.5 py-1.5 text-[#09120E]"
                >
                  <Send className="h-3.5 w-3.5" />
                </button>
              </form>
            )}
          </aside>
        )}
      </div>

      {/* Right Side Guide Panel */}
      <SideRankingsPanel gameType="blackjack" currentHandHint={myHandHint} variant="emerald" />
    </div>
  );
};
