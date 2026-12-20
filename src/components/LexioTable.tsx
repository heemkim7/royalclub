import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Bot,
  Crown,
  MessageSquare,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Send,
  Settings,
  SkipForward,
  Sparkles,
  UserPlus,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  findValidLexioMoves,
  LEXIO_SUIT_LABEL_KO,
  validateLexioSelection,
} from '../games/lexio';
import type { LexioSuit, LexioTile } from '../games/lexio';
import type { LexioSnapshot } from '../games/snapshotTypes';
import type { SeatReaction } from '../poker/types';
import { pokerSound } from '../utils/sound';
import { SideRankingsPanel } from './SideRankingsPanel';
import { ImpactBurst } from './TactileEffects';

interface LexioTableProps {
  snapshot: LexioSnapshot;
  reactions: Record<number, SeatReaction>;
  muted: boolean;
  onToggleMuted: () => void;
  onOpenRankings: () => void;
  onOpenSettings: () => void;
  onPlayTiles: (tileIds: string[]) => void;
  onPass: () => void;
  onSitDown: (seatIndex: number) => void;
  onAddBot: (seatIndex?: number) => void;
  onRemoveBot: (seatIndex: number) => void;
  onStartGame: () => void;
  onNextHand: () => void;
  onRebuy: () => void;
  onSendChat: (text: string) => void;
  onSendReaction: (text: string) => void;
}

const QUICK_REACTIONS = ['🔥 렉시오!', '☀️ 해 2 떴다', '😅 패스합니다', '👏 좋은 족보'];

const SUIT_THEME: Record<
  LexioSuit,
  {
    color: string;
    border: string;
    glow: string;
    bg: string;
    hanja: string;
    label: string;
  }
> = {
  cloud: {
    color: '#38BDF8',
    border: 'border-sky-400/70',
    glow: 'shadow-[0_0_12px_rgba(56,189,248,0.28)]',
    bg: 'from-[#0C1C2B] via-[#09121C] to-[#060B11]',
    hanja: '云',
    label: '구름',
  },
  star: {
    color: '#FACC15',
    border: 'border-yellow-400/75',
    glow: 'shadow-[0_0_12px_rgba(250,204,21,0.28)]',
    bg: 'from-[#221C09] via-[#151107] to-[#0C0904]',
    hanja: '星',
    label: '별',
  },
  moon: {
    color: '#4ADE80',
    border: 'border-emerald-400/75',
    glow: 'shadow-[0_0_12px_rgba(74,222,128,0.28)]',
    bg: 'from-[#0A2216] via-[#07150E] to-[#040C08]',
    hanja: '月',
    label: '달',
  },
  sun: {
    color: '#F87171',
    border: 'border-rose-400/80',
    glow: 'shadow-[0_0_12px_rgba(248,113,113,0.32)]',
    bg: 'from-[#291012] via-[#180A0B] to-[#0E0506]',
    hanja: '日',
    label: '해',
  },
};

function LexioSuitGlyph({ suit, className }: { suit: LexioSuit; className?: string }) {
  const color = SUIT_THEME[suit].color;
  if (suit === 'sun') {
    return (
      <svg viewBox="0 0 28 28" className={className} aria-hidden="true">
        <circle cx="14" cy="14" r="6.5" fill={color} />
        <g stroke={color} strokeWidth="2" strokeLinecap="round">
          <line x1="14" y1="2.5" x2="14" y2="5.5" />
          <line x1="14" y1="22.5" x2="14" y2="25.5" />
          <line x1="2.5" y1="14" x2="5.5" y2="14" />
          <line x1="22.5" y1="14" x2="25.5" y2="14" />
          <line x1="5.8" y1="5.8" x2="8" y2="8" />
          <line x1="20" y1="20" x2="22.2" y2="22.2" />
          <line x1="22.2" y1="5.8" x2="20" y2="8" />
          <line x1="8" y1="20" x2="5.8" y2="22.2" />
        </g>
      </svg>
    );
  }
  if (suit === 'moon') {
    return (
      <svg viewBox="0 0 28 28" className={className} aria-hidden="true">
        <path
          d="M19.5 4.2a9.8 9.8 0 1 0 4.3 16.4 8.2 8.2 0 0 1-11.2-11.2 8.2 8.2 0 0 1 6.9-5.2Z"
          fill={color}
        />
      </svg>
    );
  }
  if (suit === 'star') {
    return (
      <svg viewBox="0 0 28 28" className={className} aria-hidden="true">
        <path
          d="M14 2.8l3.2 6.8 7.5 1-5.5 5.2 1.4 7.4L14 19.6l-6.6 3.6 1.4-7.4-5.5-5.2 7.5-1L14 2.8Z"
          fill={color}
        />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 28 28" className={className} aria-hidden="true">
      <path
        d="M8.5 21h11.2a4.8 4.8 0 0 0 .8-9.5A6.2 6.2 0 0 0 8.8 9.8a4.6 4.6 0 0 0-.3 11.2Z"
        fill={color}
      />
    </svg>
  );
}

const LexioTileView: React.FC<{
  tile: LexioTile;
  size?: 'sm' | 'md';
  selected?: boolean;
  clickable?: boolean;
  onClick?: () => void;
}> = ({ tile, size = 'md', selected = false, clickable = false, onClick }) => {
  const theme = SUIT_THEME[tile.suit];
  const dim =
    size === 'sm'
      ? 'w-[40px] h-[58px] sm:w-[48px] sm:h-[70px] short:w-[38px] short:h-[54px] rounded-[7px]'
      : 'w-[40px] h-[60px] sm:w-[62px] sm:h-[92px] short:w-[44px] short:h-[64px] rounded-[7px] sm:rounded-[9px]';

  const body = (
    <div
      className={`relative flex flex-col items-center justify-between overflow-hidden border-[1.5px] bg-gradient-to-b select-none transition-transform duration-150 ${dim} ${
        theme.bg
      } ${
        selected
          ? 'border-[#F5E0A3] ring-2 ring-[#F5E0A3] -translate-y-2 shadow-[0_10px_22px_rgba(245,224,163,0.45)]'
          : `${theme.border} ${theme.glow}`
      } ${clickable ? 'cursor-pointer hover:-translate-y-1 active:scale-95' : ''}`}
    >
      {/* Top glossy highlight strip */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[28%] bg-gradient-to-b from-white/14 to-transparent" />

      {/* Top row: number badge */}
      <div className="relative z-10 flex w-full items-center justify-between px-1 sm:px-1.5 pt-1 short:px-1 short:pt-0.5">
        <span
          className={`font-mono-num font-black leading-none tracking-tight ${
            size === 'sm' ? 'text-xs sm:text-sm short:text-xs' : 'text-xs sm:text-lg short:text-sm'
          }`}
          style={{ color: tile.number === 2 ? '#FFFFFF' : theme.color }}
        >
          {tile.number}
        </span>
        {tile.number === 2 && (
          <span className="rounded bg-white/15 px-0.5 sm:px-1 text-[7px] sm:text-[8px] font-extrabold text-amber-200 leading-tight">
            ★
          </span>
        )}
      </div>

      {/* Center glowing suit emblem */}
      <div className="relative z-10 flex flex-1 items-center justify-center">
        <LexioSuitGlyph
          suit={tile.suit}
          className={
            size === 'sm'
              ? 'h-4 w-4 sm:h-6 sm:w-6 short:h-4 short:w-4'
              : 'h-5 w-5 sm:h-7 sm:w-7 short:h-5 short:w-5'
          }
        />
      </div>

      {/* Bottom hanja + suit label bar */}
      <div className="relative z-10 flex w-full items-center justify-between px-1 sm:px-1.5 pb-1 short:px-1 short:pb-0.5">
        <span className="text-[7px] sm:text-[9px] short:text-[7px] font-bold opacity-80" style={{ color: theme.color }}>
          {theme.label}
        </span>
        <span className="text-[9px] sm:text-[11px] short:text-[9px] font-black leading-none" style={{ color: theme.color }}>
          {theme.hanja}
        </span>
      </div>
    </div>
  );

  if (clickable && onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-label={`${LEXIO_SUIT_LABEL_KO[tile.suit]} ${tile.number}`}
        className="focus:outline-none shrink-0"
      >
        {body}
      </button>
    );
  }
  return <div className="shrink-0">{body}</div>;
};

export const LexioTable: React.FC<LexioTableProps> = ({
  snapshot,
  reactions,
  muted,
  onToggleMuted,
  onOpenRankings,
  onOpenSettings,
  onPlayTiles,
  onPass,
  onSitDown,
  onAddBot,
  onRemoveBot,
  onStartGame,
  onNextHand,
  onRebuy,
  onSendChat,
  onSendReaction,
}) => {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<'chat' | 'log'>('chat');
  const [playedModalOpen, setPlayedModalOpen] = useState(false);
  const [chatText, setChatText] = useState('');
  const [nowMs, setNowMs] = useState(Date.now());
  const [trickBurstSeq, setTrickBurstSeq] = useState(0);

  const lastSoundSeqRef = useRef(-1);
  const lastHeroPlayAtRef = useRef(0);
  const prevTurnActiveRef = useRef(false);
  const prevTrickSigRef = useRef<string | null>(null);

  const isHost = snapshot.hostId === snapshot.youPlayerId;
  const heroSeat = snapshot.youSeatIndex >= 0 ? snapshot.seats[snapshot.youSeatIndex] : null;
  const hasEmptySeat = snapshot.seats.some((s) => s === null);
  const playableCount = snapshot.seats.filter((s) => s && s.chips > 0).length;

  const playedIdSet = useMemo(() => new Set((snapshot.playedTiles ?? []).map((t) => `${t.suit}-${t.number}`)), [snapshot.playedTiles]);
  const totalDeckCount = snapshot.maxNumberInDeck * 4;
  const heroHandIdSet = useMemo(() => new Set((heroSeat?.hand ?? []).map((t) => `${t.suit}-${t.number}`)), [heroSeat?.hand]);
  const powerOrderNumbers = useMemo(() => {
    const nums: number[] = [];
    for (let n = 3; n <= snapshot.maxNumberInDeck; n++) nums.push(n);
    nums.push(1, 2);
    return nums;
  }, [snapshot.maxNumberInDeck]);
  const isHeroTurn =
    snapshot.phase === 'PLAYING' &&
    !snapshot.paused &&
    snapshot.youSeatIndex >= 0 &&
    snapshot.currentTurnIndex === snapshot.youSeatIndex;

  useEffect(() => {
    const owned = new Set((heroSeat?.hand ?? []).map((t) => t.id));
    setSelectedIds((prev) => prev.filter((id) => owned.has(id)));
  }, [heroSeat?.hand, snapshot.handNumber, snapshot.phase]);

  useEffect(() => {
    if (!snapshot.turnDeadline || snapshot.paused) return;
    const t = setInterval(() => setNowMs(Date.now()), 150);
    return () => clearInterval(t);
  }, [snapshot.turnDeadline, snapshot.paused]);

  const turnProgress = useMemo(() => {
    if (!snapshot.turnDeadline || snapshot.turnTimeoutSec <= 0) return 1;
    return Math.min(1, Math.max(0, (snapshot.turnDeadline - nowMs) / (snapshot.turnTimeoutSec * 1000)));
  }, [snapshot.turnDeadline, snapshot.turnTimeoutSec, nowMs]);

  useEffect(() => {
    const sig = snapshot.currentTrick
      ? `${snapshot.currentTrick.playerId}:${snapshot.currentTrick.tiles.map((t) => t.id).join(',')}`
      : null;
    if (sig && sig !== prevTrickSigRef.current) {
      setTrickBurstSeq((s) => s + 1);
    }
    prevTrickSigRef.current = sig;
  }, [snapshot.currentTrick]);

  useEffect(() => {
    const ev = snapshot.lastSoundEvent;
    if (!ev) return;
    if (ev.seq <= lastSoundSeqRef.current) return;
    lastSoundSeqRef.current = ev.seq;

    const recentHeroPlay = Date.now() - lastHeroPlayAtRef.current < 550;
    if (ev.kind === 'deal') pokerSound.playCardDeal(5);
    else if (ev.kind === 'play' && !recentHeroPlay) {
      const count = snapshot.currentTrick?.tiles.length ?? 1;
      const strong = count >= 3 || Boolean(snapshot.currentTrick?.tiles.some((t) => t.number === 2));
      pokerSound.playTileSlam(count, strong);
    } else if (ev.kind === 'pass') pokerSound.playTurnPass();
    else if (ev.kind === 'clear') pokerSound.playChipSweep();
    else if (ev.kind === 'special') pokerSound.playRevolutionBoom();
    else if (ev.kind === 'win') {
      if (heroSeat && heroSeat.handCount === 0) pokerSound.playWinFanfare();
      else pokerSound.playChipSweep();
    }
  }, [snapshot.lastSoundEvent, snapshot.currentTrick, heroSeat]);

  useEffect(() => {
    if (isHeroTurn && !prevTurnActiveRef.current) {
      pokerSound.playTurnAlert();
    }
    prevTurnActiveRef.current = isHeroTurn;
  }, [isHeroTurn]);

  const selectedTiles = useMemo(() => {
    const map = new Map((heroSeat?.hand ?? []).map((t) => [t.id, t]));
    return selectedIds.map((id) => map.get(id)).filter((t): t is LexioTile => Boolean(t));
  }, [heroSeat?.hand, selectedIds]);

  const selectionCheck = useMemo(() => {
    if (selectedTiles.length === 0) return null;
    return validateLexioSelection(selectedTiles, snapshot.currentTrick, snapshot.maxNumberInDeck, snapshot.mustPlayCloud3);
  }, [selectedTiles, snapshot.currentTrick, snapshot.maxNumberInDeck, snapshot.mustPlayCloud3]);

  const validMoves = useMemo(() => {
    if (!isHeroTurn || !heroSeat?.hand) return [];
    return findValidLexioMoves(heroSeat.hand, snapshot.currentTrick, snapshot.maxNumberInDeck, snapshot.mustPlayCloud3);
  }, [isHeroTurn, heroSeat?.hand, snapshot.currentTrick, snapshot.maxNumberInDeck, snapshot.mustPlayCloud3]);

  const toggleTile = (id: string) => {
    if (!isHeroTurn) return;
    pokerSound.unlock();
    pokerSound.playTileSelect();
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleAutoRecommend = () => {
    if (validMoves.length === 0) return;
    pokerSound.unlock();
    pokerSound.playTileSelect();
    const curKey = [...selectedIds].sort().join(',');
    const idx = validMoves.findIndex((m) => m.map((t) => t.id).sort().join(',') === curKey);
    const nextMove = validMoves[(idx + 1) % validMoves.length];
    setSelectedIds(nextMove.map((t) => t.id));
  };

  const sideHint = snapshot.mustPlayCloud3
    ? '구름 3 포함 필수!'
    : snapshot.currentTrick
      ? snapshot.currentTrick.eval.labelKo
      : '자유 선 (1·2·3·5장)';

  return (
    <div className="relative flex h-[100dvh] w-full flex-col overflow-hidden bg-[#090F17] text-[#F5F2EB]">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(249,115,22,0.18)_0%,rgba(9,15,23,0.97)_74%)]" />

      {/* Header */}
      <header className="relative z-30 flex items-center justify-between gap-2 border-b border-white/10 bg-[#0D1622]/95 px-3 py-2 sm:px-5 short:py-1 short:px-2.5">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
          <span className="rounded bg-orange-500/25 border border-orange-400/50 px-2 py-0.5 text-[11px] font-bold text-orange-200 whitespace-nowrap">
            렉시오
          </span>
          <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-mono-num font-bold text-sky-200 whitespace-nowrap shrink-0">
            1~{snapshot.maxNumberInDeck}
          </span>
          <span className="font-semibold text-xs sm:text-sm text-[#F5E0A3] truncate">{snapshot.roomName}</span>
          <div className="hidden md:flex items-center gap-2 text-xs text-[#9AA8BA] whitespace-nowrap tabular-nums shrink-0">
            <span>판 #{snapshot.handNumber}</span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {isHost && hasEmptySeat && (
            <button
              type="button"
              onClick={() => onAddBot()}
              className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/35 bg-[#11241B] px-2.5 py-1.5 short:py-1 short:px-2 text-xs font-semibold text-emerald-200 hover:bg-[#193326] whitespace-nowrap"
            >
              <Bot className="h-3.5 w-3.5 text-emerald-400" />
              <span className="hidden sm:inline">+ AI</span>
            </button>
          )}
          <button
            type="button"
            onClick={onOpenRankings}
            className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-[#142233] px-2.5 py-1.5 short:py-1 short:px-2 text-xs font-medium text-[#E4ECF5] hover:bg-white/10 whitespace-nowrap"
          >
            <BookOpen className="h-3.5 w-3.5 text-[#D4AF37]" />
            <span className="hidden sm:inline">족보표</span>
          </button>
          <button
            type="button"
            onClick={onToggleMuted}
            aria-label={muted ? '효과음 켜기' : '효과음 끄기'}
            className="rounded-lg border border-white/15 bg-[#142233] p-1.5 short:p-1 text-[#E4ECF5] hover:bg-white/10"
          >
            {muted ? <VolumeX className="h-4 w-4 text-rose-400" /> : <Volume2 className="h-4 w-4 text-[#D4AF37]" />}
          </button>
          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="테이블 설정"
            className="rounded-lg border border-white/15 bg-[#142233] p-1.5 short:p-1 text-[#E4ECF5] hover:bg-white/10"
          >
            <Settings className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Main Arena + Side Guide */}
      <div className="relative z-10 flex flex-1 min-h-0 overflow-hidden">
        <main className="flex flex-1 flex-col justify-between gap-2 short:gap-1 p-2.5 sm:p-4 short:p-1.5 min-h-0 min-w-0">
          {/* Seats Row */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 short:grid-cols-5 gap-2 short:gap-1.5 shrink-0">
            {snapshot.seats.map((seat, idx) => {
              if (!seat) {
                return (
                  <div
                    key={idx}
                    className="flex items-center justify-center gap-1.5 rounded-xl border border-dashed border-white/15 bg-[#101C2B]/70 px-2 py-2 short:py-1"
                  >
                    {snapshot.youSeatIndex === -1 && (
                      <button
                        type="button"
                        onClick={() => onSitDown(idx)}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#E4ECF5] hover:text-white whitespace-nowrap"
                      >
                        <UserPlus className="h-3 w-3 text-[#D4AF37]" />
                        <span>앉기</span>
                      </button>
                    )}
                    {isHost && (
                      <button
                        type="button"
                        onClick={() => onAddBot(idx)}
                        className="inline-flex items-center gap-1 rounded border border-emerald-500/30 bg-emerald-950/50 px-2 py-0.5 text-[10px] font-semibold text-emerald-300 whitespace-nowrap"
                      >
                        <Bot className="h-3 w-3" />
                        <span>+ AI</span>
                      </button>
                    )}
                    {snapshot.youSeatIndex !== -1 && !isHost && (
                      <span className="text-[11px] text-white/35">빈 자리</span>
                    )}
                  </div>
                );
              }

              const isHero = seat.playerId === snapshot.youPlayerId;
              const isWinner = snapshot.phase === 'ROUND_END' && seat.handCount === 0 && seat.inRound;
              const reaction = reactions[idx];

              return (
                <div
                  key={idx}
                  className={`relative rounded-xl border px-2.5 py-2 short:px-2 short:py-1 transition-all ${
                    isWinner
                      ? 'border-[#D4AF37] bg-[#2D2111]/92 ring-2 ring-[#D4AF37]'
                      : seat.isTurn
                        ? 'border-orange-400 bg-[#261912]/95 ring-2 ring-orange-400/75'
                        : seat.passedThisTrick
                          ? 'border-white/10 bg-[#0E1724]/70 opacity-65'
                          : 'border-white/12 bg-[#101C2B]/92'
                  }`}
                >
                  {reaction && (
                    <div className="animate-reaction-bubble pointer-events-none absolute -bottom-7 left-1/2 -translate-x-1/2 z-30 rounded-lg border border-[#D4AF37]/50 bg-[#0D1622] px-2 py-0.5 text-[10px] font-semibold text-[#F5E0A3] shadow-lg whitespace-nowrap">
                      {reaction.text}
                    </div>
                  )}
                  {seat.isTurn && (
                    <div className="absolute inset-x-1 top-0 h-[2.5px] overflow-hidden rounded-t-xl bg-white/10">
                      <div className="h-full bg-orange-400" style={{ width: `${Math.round(turnProgress * 100)}%` }} />
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-1">
                    <div className="flex items-center gap-1 min-w-0">
                      {seat.isBot && <Bot className="h-3.5 w-3.5 shrink-0 text-emerald-400" />}
                      <span className={`truncate text-[13px] sm:text-sm short:text-xs font-bold ${isHero ? 'text-[#F5E0A3]' : 'text-white'}`}>
                        {seat.name}
                      </span>
                    </div>
                    {isHost && seat.isBot && (
                      <button
                        type="button"
                        onClick={() => onRemoveBot(idx)}
                        aria-label={`${seat.name} 제거`}
                        className="rounded p-0.5 text-[#8A9BB0] hover:text-rose-300"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    )}
                  </div>

                  <div className="mt-1 short:mt-0.5 flex items-center justify-between gap-1 text-xs sm:text-[13px] tabular-nums">
                    <span className="font-mono-num font-bold text-[#D4E0EE]">{seat.chips.toLocaleString()}</span>
                    <span className="font-bold text-orange-300 whitespace-nowrap">
                      {isWinner ? '👑 승리' : `${seat.handCount}장`}
                    </span>
                  </div>

                  <div className="mt-1 short:mt-0.5 flex items-center justify-between gap-1 min-h-[16px]">
                    {seat.lastActionText ? (
                      <span className="truncate text-[10px] font-semibold text-sky-200">
                        {seat.lastActionText}
                      </span>
                    ) : (
                      <span />
                    )}
                    {snapshot.phase === 'ROUND_END' && seat.twosLeft > 0 && (
                      <span className="rounded border border-rose-400/50 bg-rose-950/70 px-1 text-[9px] font-extrabold text-rose-200 whitespace-nowrap">
                        2×{seat.twosLeft} 벌점
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Center Trick Felt */}
          <div className="relative flex flex-1 min-h-0 flex-col items-center justify-center rounded-2xl border-2 border-orange-400/30 bg-gradient-to-b from-[#132234]/85 to-[#0B1420]/95 px-3 py-2.5 short:py-1 shadow-2xl overflow-y-auto">
            {snapshot.phase === 'WAITING' ? (
              <div className="flex flex-col items-center text-center max-w-sm">
                <Crown className="h-9 w-9 short:h-6 short:w-6 text-orange-400" />
                <h2 className="mt-2 short:mt-1 text-lg short:text-sm font-bold text-white">
                  {playableCount < 2 ? '친구를 기다리는 중입니다' : '렉시오(Lexio) 준비 완료'}
                </h2>
                <p className="mt-1 short:hidden text-xs text-[#A8B9CC]">
                  3인(1~9) · 4인(1~13) · 5인(1~15) 타일 자동 조정! 문양 구름&lt;별&lt;달&lt;해, 숫자 3&lt;…&lt;15&lt;1&lt;2 서열로 타일을 먼저 터세요.
                </p>
                <div className="mt-4 short:mt-2 flex items-center gap-2">
                  {isHost && hasEmptySeat && (
                    <button
                      type="button"
                      onClick={() => onAddBot()}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-[#1A2D42] px-3 py-2 short:py-1.5 text-xs font-semibold text-white"
                    >
                      <Bot className="h-3.5 w-3.5 text-[#D4AF37]" />
                      <span>AI 추가</span>
                    </button>
                  )}
                  {isHost && playableCount >= 2 && (
                    <button
                      type="button"
                      onClick={onStartGame}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#D4AF37] px-4 py-2 short:py-1.5 text-xs font-bold text-[#09120E] hover:bg-[#E2BE4C]"
                    >
                      <Play className="h-3.5 w-3.5" />
                      <span>게임 시작</span>
                    </button>
                  )}
                </div>
              </div>
            ) : snapshot.phase === 'ROUND_END' ? (
              <div className="animate-callout-pop flex flex-col items-center gap-2 short:gap-1 max-w-md w-full rounded-xl border border-[#D4AF37]/60 bg-[#0E1826]/95 px-4 py-3 short:px-3 short:py-1.5 shadow-2xl max-h-full overflow-y-auto">
                <div className="text-sm sm:text-base font-extrabold text-[#F5E0A3] text-center">
                  {snapshot.lastEventBanner ?? '라운드 종료!'}
                </div>
                <div className="w-full space-y-1">
                  {[...snapshot.seats]
                    .filter((s): s is NonNullable<typeof s> => Boolean(s && s.inRound))
                    .sort((a, b) => a.handCount - b.handCount)
                    .map((s) => (
                      <div key={s.playerId} className="rounded bg-white/5 px-2 py-1.5 space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-white truncate">
                            {s.handCount === 0 ? '👑 ' : ''}
                            {s.name} ({s.handCount}장 남음{s.twosLeft > 0 ? ` · 2 ${s.twosLeft}장 ×${Math.pow(2, s.twosLeft)}` : ''})
                          </span>
                          <span
                            className={`font-mono-num font-bold shrink-0 ml-2 ${
                              s.chipDelta > 0 ? 'text-emerald-300' : s.chipDelta < 0 ? 'text-rose-300' : 'text-white/60'
                            }`}
                          >
                            {s.chipDelta > 0 ? `+${s.chipDelta.toLocaleString()}` : s.chipDelta.toLocaleString()}
                          </span>
                        </div>
                        {s.hand && s.hand.length > 0 && (
                          <div className="flex flex-wrap gap-1">
                            {s.hand.map((tile) => (
                              <span
                                key={tile.id}
                                className="inline-flex items-center gap-0.5 rounded border px-1.5 py-0.5 text-[10px] font-bold bg-black/50"
                                style={{
                                  borderColor: SUIT_THEME[tile.suit].color + '80',
                                  color: tile.number === 2 ? '#FFFFFF' : SUIT_THEME[tile.suit].color,
                                }}
                              >
                                <span>{SUIT_THEME[tile.suit].hanja}</span>
                                <span className="font-mono-num">{tile.number}</span>
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                </div>
                {isHost && (
                  <button
                    type="button"
                    onClick={onNextHand}
                    className="mt-1 inline-flex items-center gap-1.5 rounded-lg bg-[#D4AF37] px-4 py-1.5 text-xs font-bold text-[#09120E] hover:bg-[#E2BE4C]"
                  >
                    <Play className="h-3.5 w-3.5" />
                    <span>다음 라운드 바로 시작</span>
                  </button>
                )}
              </div>
            ) : (
              <>
                {snapshot.lastEventBanner && (
                  <div className="mb-2 short:mb-1 rounded-lg border border-orange-400/40 bg-black/45 px-3 py-1 text-xs font-semibold text-[#F5E0A3] text-center">
                    {snapshot.lastEventBanner}
                  </div>
                )}

                {/* Current Trick + Always-Visible High-Contrast Played Tiles Matrix (스크롤 없이 한눈에 보기) */}
                <div className="flex w-full max-w-4xl flex-col items-center justify-center gap-1.5 short:flex-row short:items-center short:justify-center short:gap-2.5">
                  <div className="flex flex-col items-center justify-center shrink-0">
                    {snapshot.currentTrick ? (
                      <div
                        key={`trick-${trickBurstSeq}`}
                        className={`relative flex flex-col items-center gap-1.5 short:gap-1 ${
                          trickBurstSeq > 0 ? 'animate-table-thud' : ''
                        }`}
                      >
                        {trickBurstSeq > 0 && (
                          <ImpactBurst
                            burstKey={trickBurstSeq}
                            label={snapshot.currentTrick.tiles.length >= 3 ? '쾅!' : '탁!'}
                            tone={snapshot.currentTrick.tiles.length >= 5 ? 'gold' : 'orange'}
                            heavy={snapshot.currentTrick.tiles.length >= 2}
                          />
                        )}
                        <div className="text-xs font-semibold text-sky-200 text-center">
                          {snapshot.currentTrick.playerName} ·{' '}
                          <strong className="text-[#F5E0A3]">{snapshot.currentTrick.eval.labelKo}</strong>
                        </div>
                        <div className="flex flex-wrap items-center justify-center gap-1.5 sm:gap-2">
                          {snapshot.currentTrick.tiles.map((t, idx) => (
                            <div
                              key={t.id}
                              className="animate-tile-slam"
                              style={{ animationDelay: `${idx * 45}ms` }}
                            >
                              <LexioTileView tile={t} size="md" />
                            </div>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <div className="rounded-xl border border-dashed border-orange-400/45 bg-black/40 px-4 py-2.5 short:py-1.5 text-center">
                        <div className="text-xs sm:text-sm font-bold text-[#F5E0A3]">
                          {snapshot.mustPlayCloud3 ? '첫 턴: 구름 3 포함 필수!' : '새 턴 선(리드)!'}
                        </div>
                        <div className="text-[11px] text-[#B4C4D6] mt-0.5 short:hidden">
                          싱글(1) · 페어(2) · 트리플(3) · 5장 족보(스트레이트~스티플)를 자유롭게 내세요
                        </div>
                      </div>
                    )}

                    {snapshot.paused && (
                      <div className="mt-2 inline-flex items-center gap-1 rounded-lg border border-amber-400/50 bg-black/80 px-3 py-1 text-xs font-bold text-amber-300">
                        <Pause className="h-3.5 w-3.5" />
                        <span>일시정지됨</span>
                      </div>
                    )}
                  </div>

                  {/* Always-visible 4-suit Played Tiles Board */}
                  <button
                    type="button"
                    data-lexio-played-btn="true"
                    onClick={() => setPlayedModalOpen(true)}
                    className="w-full max-w-[460px] short:max-w-[330px] rounded-lg border border-white/15 bg-[#08101A]/90 px-2 py-1.5 short:px-1.5 short:py-1 text-left hover:border-orange-400/55 transition-colors"
                  >
                    <div className="mb-1 short:mb-0.5 flex items-center justify-between gap-2 text-[10px] short:text-[9px]">
                      <span className="font-bold text-[#F5E0A3] whitespace-nowrap">
                        나온 패 <span className="hidden sm:inline short:hidden font-normal text-[#9BB0C7]">(클릭 확대)</span>
                      </span>
                      <div className="flex items-center gap-1.5 text-[9px] text-[#9BB0C7] whitespace-nowrap">
                        <span className="inline-flex items-center gap-0.5">
                          <span className="h-2 w-2 rounded-[2px] bg-[#F87171]" />
                          나옴
                        </span>
                        <span className="inline-flex items-center gap-0.5">
                          <span className="h-2 w-2 rounded-[2px] border border-dashed border-[#D4AF37]" />
                          내패
                        </span>
                        <span className="font-mono-num font-bold text-sky-200">
                          {(snapshot.playedTiles ?? []).length}/{totalDeckCount}
                        </span>
                      </div>
                    </div>
                    <div className="space-y-[3px] short:space-y-[2px]">
                      {(['sun', 'moon', 'star', 'cloud'] as LexioSuit[]).map((suit) => {
                        const theme = SUIT_THEME[suit];
                        return (
                          <div key={suit} className="flex items-center gap-1">
                            <span
                              className="w-3.5 shrink-0 text-center text-[9.5px] short:text-[8.5px] font-black leading-none"
                              style={{ color: theme.color }}
                            >
                              {theme.hanja}
                            </span>
                            <div
                              className="grid flex-1 gap-[2px]"
                              style={{ gridTemplateColumns: `repeat(${powerOrderNumbers.length}, minmax(0, 1fr))` }}
                            >
                              {powerOrderNumbers.map((num) => {
                                const key = `${suit}-${num}`;
                                const isPlayed = playedIdSet.has(key);
                                const isMine = heroHandIdSet.has(key);
                                return (
                                  <span
                                    key={key}
                                    className={`flex h-[15px] sm:h-[20px] short:h-[13px] items-center justify-center rounded-[2.5px] text-[8.5px] sm:text-[10px] short:text-[8px] font-mono-num leading-none ${
                                      isPlayed
                                        ? 'font-black text-[#08101A] shadow-sm'
                                        : isMine
                                          ? 'border border-dashed border-[#D4AF37]/85 bg-[#D4AF37]/15 font-bold text-[#F5E0A3]'
                                          : 'border border-white/8 bg-white/[0.03] font-medium text-white/25'
                                    }`}
                                    style={isPlayed ? { backgroundColor: theme.color } : undefined}
                                  >
                                    {num}
                                  </span>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </button>
                </div>
              </>
            )}
          </div>

          {/* Hero Hand Area */}
          {heroSeat && heroSeat.hand && heroSeat.hand.length > 0 && snapshot.phase === 'PLAYING' && (
            <section className="rounded-xl border border-white/12 bg-[#0D1622]/94 px-2.5 sm:px-3 py-2 short:py-1 shadow-xl shrink-0">
              <div className="mb-1 short:mb-0.5 flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-[#F5E0A3] whitespace-nowrap truncate">
                  내 타일 ({heroSeat.hand.length}장)
                  <span className="hidden sm:inline text-[#9BB0C7] font-normal"> · 구름&lt;별&lt;달&lt;해 · 3→{snapshot.maxNumberInDeck}→1→2</span>
                </span>
                {selectionCheck ? (
                  <span
                    className={`font-bold truncate ${
                      selectionCheck.valid ? 'text-emerald-300' : 'text-rose-300'
                    }`}
                  >
                    {selectionCheck.valid ? `준비: ${selectionCheck.labelKo}` : selectionCheck.error}
                  </span>
                ) : (
                  heroSeat.hand.length > 15 && (
                    <span className="sm:hidden text-[10px] font-medium text-[#9BB0C7] whitespace-nowrap">
                      ← 밀어서 보기 →
                    </span>
                  )
                )}
              </div>
              <div className="relative">
                <div
                  data-lexio-hand="true"
                  className={`flex items-center overflow-x-auto pb-2 pt-2.5 short:pt-1 px-0.5 sm:px-1 hand-scrollbar ${
                    heroSeat.hand.length >= 14
                      ? '-space-x-[20px] sm:space-x-0 sm:gap-2'
                      : heroSeat.hand.length >= 11
                        ? '-space-x-4 sm:space-x-0 sm:gap-2'
                        : heroSeat.hand.length >= 8
                          ? '-space-x-2.5 sm:space-x-0 sm:gap-2'
                          : 'gap-1 sm:gap-2 justify-center sm:justify-start'
                  }`}
                >
                  {heroSeat.hand.map((tile) => {
                    const isSelected = selectedIds.includes(tile.id);
                    return (
                      <div
                        key={tile.id}
                        className={`relative shrink-0 transition-all ${
                          isSelected ? 'z-20' : 'hover:z-10'
                        }`}
                      >
                        <LexioTileView
                          tile={tile}
                          size="md"
                          selected={isSelected}
                          clickable={isHeroTurn}
                          onClick={() => toggleTile(tile.id)}
                        />
                      </div>
                    );
                  })}
                </div>
                {heroSeat.hand.length > 15 && (
                  <div className="pointer-events-none sm:hidden absolute inset-y-0 right-0 w-6 bg-gradient-to-l from-[#0D1622]/90 to-transparent" />
                )}
              </div>
            </section>
          )}
        </main>

        <SideRankingsPanel gameType="lexio" currentHandHint={sideHint} variant="emerald" />
      </div>

      {/* Bottom Action Dock (fixed height prevents layout jump on turn changes) */}
      <footer className="relative z-30 h-[126px] sm:h-[68px] short:h-[52px] shrink-0 overflow-hidden border-t border-white/10 bg-[#0D1622]/96 px-3 py-2 short:py-1.5 sm:px-6">
        <div className="mx-auto flex h-full max-w-6xl flex-col justify-between gap-2 sm:flex-row sm:items-center sm:justify-between short:flex-row short:items-center short:justify-between">
          <div className="flex items-center gap-1.5 min-w-0 overflow-x-auto no-scrollbar">
            <button
              type="button"
              onClick={() => setDrawerOpen((v) => !v)}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-white/15 bg-[#152436] px-3 py-1.5 short:py-1 text-xs font-semibold text-[#E4ECF5] hover:bg-white/10 whitespace-nowrap"
            >
              <MessageSquare className="h-3.5 w-3.5" />
              <span>채팅 · 기록</span>
            </button>
            {QUICK_REACTIONS.slice(0, 3).map((txt, idx) => (
              <button
                key={txt}
                type="button"
                onClick={() => onSendReaction(txt)}
                className={`${idx >= 1 ? 'hidden sm:inline-flex' : 'inline-flex'} shrink-0 short:hidden rounded-lg border border-white/10 bg-[#122030] px-2 py-1.5 text-[11px] text-[#DCE6F2] hover:border-orange-400/40 whitespace-nowrap`}
              >
                {txt}
              </button>
            ))}
          </div>

          {heroSeat && heroSeat.chips <= 0 && snapshot.phase !== 'PLAYING' && (
            <button
              type="button"
              onClick={onRebuy}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#10B981] px-3.5 py-1.5 text-xs font-bold text-[#052014] whitespace-nowrap"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>리바인 (+{snapshot.startingChips.toLocaleString()})</span>
            </button>
          )}

          {isHeroTurn ? (
            <div className="flex flex-wrap items-center justify-center sm:justify-end gap-2 short:gap-1.5 shrink-0">
              <button
                type="button"
                data-lexio-auto="true"
                disabled={validMoves.length === 0}
                onClick={handleAutoRecommend}
                className="inline-flex items-center gap-1 rounded-lg border border-orange-400/45 bg-orange-950/60 px-3 py-2 short:py-1 text-xs font-semibold text-orange-200 hover:bg-orange-900/70 disabled:opacity-35 whitespace-nowrap"
              >
                <Sparkles className="h-3.5 w-3.5 text-[#D4AF37]" />
                <span>자동 추천</span>
              </button>

              {selectedIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedIds([])}
                  className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-[#152436] px-2.5 py-2 short:py-1 text-xs text-[#C2D0E0] hover:bg-white/10 whitespace-nowrap"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>해제</span>
                </button>
              )}

              {snapshot.currentTrick && (
                <button
                  type="button"
                  data-lexio-pass="true"
                  onClick={() => {
                    pokerSound.unlock();
                    setSelectedIds([]);
                    onPass();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-[#1B2F45] px-4 py-2 short:py-1 text-xs sm:text-sm short:text-xs font-bold text-[#E4ECF5] hover:bg-[#243E5A] whitespace-nowrap"
                >
                  <SkipForward className="h-3.5 w-3.5" />
                  <span>패스</span>
                </button>
              )}

              <button
                type="button"
                data-lexio-play="true"
                disabled={!selectionCheck?.valid}
                onClick={() => {
                  if (!selectionCheck?.valid) return;
                  pokerSound.unlock();
                  lastHeroPlayAtRef.current = Date.now();
                  const strong =
                    selectedTiles.length >= 3 || selectedTiles.some((t) => t.number === 2);
                  pokerSound.playTileSlam(selectedTiles.length, strong);
                  onPlayTiles(selectedIds);
                  setSelectedIds([]);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#D4AF37] px-5 py-2 short:py-1 text-xs sm:text-sm short:text-xs font-extrabold text-[#09120E] shadow-lg hover:bg-[#E2BE4C] active:scale-95 transition-transform disabled:opacity-35 whitespace-nowrap"
              >
                <span>타일 내기 ({selectedIds.length}장)</span>
              </button>
            </div>
          ) : (
            <div className="flex min-h-[38px] short:min-h-0 items-center justify-center sm:justify-end text-xs text-[#9AA8BA] whitespace-nowrap truncate">
              {snapshot.phase === 'WAITING'
                ? '호스트가 시작하면 타일을 분배합니다.'
                : snapshot.phase === 'ROUND_END'
                  ? '잠시 후 다음 라운드가 시작됩니다.'
                  : `${snapshot.seats[snapshot.currentTurnIndex]?.name ?? '상대'}의 차례입니다...`}
            </div>
          )}
        </div>
      </footer>

      {drawerOpen && (
        <aside className="fixed right-3 bottom-16 short:bottom-12 z-40 flex h-72 short:h-56 w-80 max-w-[92vw] flex-col rounded-xl border border-[#D4AF37]/30 bg-[#0D1622]/96 shadow-2xl">
          <div className="flex items-center justify-between border-b border-white/10 px-3 py-2">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setDrawerTab('chat')}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold ${
                  drawerTab === 'chat' ? 'bg-[#D4AF37] text-[#09120E]' : 'text-[#9AA8BA]'
                }`}
              >
                채팅
              </button>
              <button
                type="button"
                onClick={() => setDrawerTab('log')}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold ${
                  drawerTab === 'log' ? 'bg-[#D4AF37] text-[#09120E]' : 'text-[#9AA8BA]'
                }`}
              >
                진행 기록
              </button>
            </div>
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              className="rounded p-1 text-[#9AA8BA] hover:text-white"
              aria-label="닫기"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto px-3 py-2 space-y-1.5 text-xs">
            {drawerTab === 'chat'
              ? snapshot.chatMessages.map((m) => (
                  <div key={m.id} className={m.isSystem ? 'text-[#D4AF37]' : 'text-[#E5ECE8]'}>
                    {!m.isSystem && <strong className="text-[#F5E0A3] mr-1.5">{m.playerName}:</strong>}
                    <span>{m.text}</span>
                  </div>
                ))
              : snapshot.handLogs.map((l) => (
                  <div
                    key={l.id}
                    className={
                      l.kind === 'win'
                        ? 'text-emerald-300 font-semibold'
                        : l.kind === 'street'
                          ? 'text-[#D4AF37]'
                          : 'text-[#B8C7D9]'
                    }
                  >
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
                placeholder="메시지 입력..."
                maxLength={120}
                className="flex-1 rounded-lg border border-white/15 bg-[#080F18] px-2.5 py-1.5 text-xs text-white focus:border-[#D4AF37] focus:outline-none"
              />
              <button type="submit" className="rounded-lg bg-[#D4AF37] p-1.5 text-[#09120E]" aria-label="전송">
                <Send className="h-3.5 w-3.5" />
              </button>
            </form>
          )}
        </aside>
      )}

      {/* Played Tiles Matrix Modal (깔려있는 패 전체 현황판 - 스크롤 없음) */}
      {playedModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-2.5 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="나온 패 현황판"
        >
          <div className="flex w-full max-w-3xl flex-col rounded-xl border border-orange-400/45 bg-[#0B131E] text-[#F5F2EB] shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/10 px-3.5 py-2.5 short:py-1.5">
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-sm sm:text-base font-bold text-[#F5E0A3] truncate">
                  바닥에 나온 패 현황
                </span>
                <span className="rounded bg-white/10 px-2 py-0.5 text-[11px] font-mono-num font-bold text-sky-200 whitespace-nowrap">
                  {(snapshot.playedTiles ?? []).length} / {totalDeckCount}장
                </span>
              </div>
              <button
                type="button"
                onClick={() => setPlayedModalOpen(false)}
                aria-label="닫기"
                className="rounded-lg p-1 text-[#9AA8BA] hover:bg-white/10 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="px-3 sm:px-4 py-2.5 short:py-2 space-y-2 short:space-y-1.5">
              <div className="flex flex-wrap items-center gap-3 text-[11px] short:text-[10px] text-[#9BB0C7]">
                <span className="inline-flex items-center gap-1.5 font-semibold text-white">
                  <span className="h-3 w-3 rounded bg-[#F87171]" />
                  나온 패 (선명한 색)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-3 w-3 rounded border border-dashed border-[#D4AF37] bg-[#D4AF37]/20" />
                  내 손패 ({heroSeat?.hand?.length ?? 0}장)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-3 w-3 rounded border border-white/15 bg-white/[0.04]" />
                  미공개 (상대 패)
                </span>
              </div>

              <div className="space-y-1.5 short:space-y-1">
                {(['sun', 'moon', 'star', 'cloud'] as LexioSuit[]).map((suit) => {
                  const theme = SUIT_THEME[suit];
                  const playedCount = powerOrderNumbers.filter((n) => playedIdSet.has(`${suit}-${n}`)).length;
                  return (
                    <div key={suit} className="rounded-lg border border-white/10 bg-black/35 px-2.5 py-2 short:py-1.5">
                      <div className="mb-1 flex items-center justify-between text-xs font-bold" style={{ color: theme.color }}>
                        <span className="inline-flex items-center gap-1">
                          <LexioSuitGlyph suit={suit} className="h-3.5 w-3.5" />
                          <span>{theme.label} ({theme.hanja})</span>
                        </span>
                        <span className="font-mono-num text-[11px] opacity-90">
                          {playedCount} / {powerOrderNumbers.length}
                        </span>
                      </div>
                      <div
                        className="grid gap-1"
                        style={{ gridTemplateColumns: `repeat(${powerOrderNumbers.length}, minmax(0, 1fr))` }}
                      >
                        {powerOrderNumbers.map((num) => {
                          const key = `${suit}-${num}`;
                          const isPlayed = playedIdSet.has(key);
                          const isMine = heroHandIdSet.has(key);
                          return (
                            <div
                              key={key}
                              className={`flex h-8 short:h-7 items-center justify-center rounded text-[11px] sm:text-xs short:text-[10px] font-mono-num leading-none ${
                                isPlayed
                                  ? 'font-black text-[#08101A] shadow-[0_0_10px_rgba(255,255,255,0.22)] ring-1 ring-white/40'
                                  : isMine
                                    ? 'border border-dashed border-[#D4AF37] bg-[#D4AF37]/15 font-bold text-[#F5E0A3]'
                                    : 'border border-white/10 bg-white/[0.03] font-medium text-white/25'
                              }`}
                              style={isPlayed ? { backgroundColor: theme.color } : undefined}
                            >
                              {num}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
