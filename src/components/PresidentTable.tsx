import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Bot,
  Crown,
  Flame,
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
import { findValidPresidentMoves, validatePresidentSelection } from '../games/president';
import type { PresidentCard, PresidentTitle } from '../games/president';
import type { PresidentSnapshot } from '../games/snapshotTypes';
import type { SeatReaction } from '../poker/types';
import { pokerSound } from '../utils/sound';
import { PlayingCard } from './PlayingCard';
import { SideRankingsPanel } from './SideRankingsPanel';
import { ImpactBurst } from './TactileEffects';

interface PresidentTableProps {
  snapshot: PresidentSnapshot;
  reactions: Record<number, SeatReaction>;
  fourColor: boolean;
  muted: boolean;
  onToggleMuted: () => void;
  onOpenRankings: () => void;
  onOpenSettings: () => void;
  onPlayCards: (cardIds: string[]) => void;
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

const QUICK_REACTIONS = ['👑 이번 판 대통령!', '🔥 혁명 간다!', '😅 패스할게요', '👏 잘 쳤다'];

function titleBadgeStyle(title: PresidentTitle | null): { text: string; cls: string } | null {
  if (!title) return null;
  if (title === '대통령') return { text: '👑 대통령', cls: 'bg-amber-400/25 text-amber-200 border-amber-400/50' };
  if (title === '부통령') return { text: '🎖️ 부통령', cls: 'bg-sky-400/20 text-sky-200 border-sky-400/40' };
  if (title === '평민') return { text: '평민', cls: 'bg-white/10 text-white/80 border-white/20' };
  if (title === '빈민') return { text: '빈민', cls: 'bg-orange-950/70 text-orange-300 border-orange-400/35' };
  return { text: '🥲 꼴찌', cls: 'bg-rose-950/70 text-rose-300 border-rose-400/40' };
}

const PresidentCardView: React.FC<{
  card: PresidentCard;
  size?: 'sm' | 'md' | 'hand';
  fourColor?: boolean;
  selected?: boolean;
  clickable?: boolean;
  onClick?: () => void;
}> = ({ card, size = 'md', fourColor = false, selected = false, clickable = false, onClick }) => {
  if (card.isJoker) {
    const dim =
      size === 'sm'
        ? 'w-12 h-[68px] short:w-9 short:h-[50px] rounded-[6px]'
        : size === 'hand'
          ? 'w-[42px] h-[60px] sm:w-[68px] sm:h-[96px] short:w-11 short:h-[62px] rounded-[7px] sm:rounded-[8px]'
          : 'w-[60px] h-[84px] sm:w-[68px] sm:h-[96px] short:w-11 short:h-[62px] rounded-[8px]';
    const content = (
      <div
        className={`relative flex flex-col items-center justify-center bg-gradient-to-b from-[#2A1042] via-[#180828] to-[#0E0518] border select-none transition-transform duration-150 ${dim} ${
          selected
            ? 'border-[#E6C15A] ring-2 ring-[#E6C15A] -translate-y-2 shadow-[0_10px_22px_rgba(212,175,55,0.45)]'
            : 'border-[#D4AF37]/65 shadow-[0_6px_14px_rgba(0,0,0,0.5)]'
        } ${clickable ? 'cursor-pointer hover:-translate-y-1' : ''}`}
      >
        <span className="text-base sm:text-lg short:text-xs">🃏</span>
        <span className="mt-0.5 text-[9px] sm:text-[10px] short:text-[8px] font-extrabold tracking-wider text-[#F5E0A3]">
          JOKER
        </span>
      </div>
    );
    if (clickable && onClick) {
      return (
        <button type="button" onClick={onClick} className="focus:outline-none">
          {content}
        </button>
      );
    }
    return content;
  }

  const cardNode = (
    <PlayingCard
      card={card}
      size={size}
      fourColor={fourColor}
      highlighted={selected}
      className={clickable ? 'cursor-pointer hover:-translate-y-1' : ''}
    />
  );

  if (clickable && onClick) {
    return (
      <button type="button" onClick={onClick} className="focus:outline-none">
        {cardNode}
      </button>
    );
  }
  return cardNode;
};

export const PresidentTable: React.FC<PresidentTableProps> = ({
  snapshot,
  reactions,
  fourColor,
  muted,
  onToggleMuted,
  onOpenRankings,
  onOpenSettings,
  onPlayCards,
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
  const isHeroTurn =
    snapshot.phase === 'PLAYING' &&
    !snapshot.paused &&
    snapshot.youSeatIndex >= 0 &&
    snapshot.currentTurnIndex === snapshot.youSeatIndex;

  // Clear stale selection whenever hand updates
  useEffect(() => {
    const owned = new Set((heroSeat?.hand ?? []).map((c) => c.id));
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
      ? `${snapshot.currentTrick.playerId}:${snapshot.currentTrick.cards.map((c) => c.id).join(',')}`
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
      const count = snapshot.currentTrick?.cards.length ?? 1;
      pokerSound.playCardSlam(count, count >= 3 || snapshot.revolution);
    } else if (ev.kind === 'pass') pokerSound.playTurnPass();
    else if (ev.kind === 'clear') pokerSound.playChipSweep();
    else if (ev.kind === 'revolution') pokerSound.playRevolutionBoom();
    else if (ev.kind === 'win') {
      const heroTitle = heroSeat?.title;
      if (heroTitle === '대통령' || heroTitle === '부통령') pokerSound.playWinFanfare();
      else pokerSound.playChipSweep();
    }
  }, [snapshot.lastSoundEvent, snapshot.currentTrick, snapshot.revolution, heroSeat?.title]);

  useEffect(() => {
    if (isHeroTurn && !prevTurnActiveRef.current) {
      pokerSound.playTurnAlert();
    }
    prevTurnActiveRef.current = isHeroTurn;
  }, [isHeroTurn]);

  const selectedCards = useMemo(() => {
    const map = new Map((heroSeat?.hand ?? []).map((c) => [c.id, c]));
    return selectedIds.map((id) => map.get(id)).filter((c): c is PresidentCard => Boolean(c));
  }, [heroSeat?.hand, selectedIds]);

  const selectionCheck = useMemo(() => {
    if (selectedCards.length === 0) return null;
    return validatePresidentSelection(selectedCards, snapshot.currentTrick, snapshot.revolution);
  }, [selectedCards, snapshot.currentTrick, snapshot.revolution]);

  const validMoves = useMemo(() => {
    if (!isHeroTurn || !heroSeat?.hand) return [];
    return findValidPresidentMoves(heroSeat.hand, snapshot.currentTrick, snapshot.revolution);
  }, [isHeroTurn, heroSeat?.hand, snapshot.currentTrick, snapshot.revolution]);

  const toggleCard = (id: string) => {
    if (!isHeroTurn) return;
    pokerSound.unlock();
    pokerSound.playTileSelect();
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleAutoRecommend = () => {
    if (validMoves.length === 0) return;
    pokerSound.unlock();
    pokerSound.playTileSelect();
    // Pick weakest valid move (preferring multi-card when leading)
    const sorted = [...validMoves].sort((a, b) => {
      if (!snapshot.currentTrick && a.length !== b.length) return b.length - a.length;
      const pa = validatePresidentSelection(a, snapshot.currentTrick, snapshot.revolution).power;
      const pb = validatePresidentSelection(b, snapshot.currentTrick, snapshot.revolution).power;
      return pa - pb;
    });
    const curKey = [...selectedIds].sort().join(',');
    const idx = sorted.findIndex((m) => m.map((c) => c.id).sort().join(',') === curKey);
    const nextMove = sorted[(idx + 1) % sorted.length];
    setSelectedIds(nextMove.map((c) => c.id));
  };

  const sideHint = snapshot.revolution
    ? '혁명 발동 중! (3 최강 · 2 최약)'
    : heroSeat?.title
      ? `확정 계급: ${heroSeat.title}`
      : snapshot.currentTrick
        ? `${snapshot.currentTrick.count}장 이상 내기`
        : '자유 선(리드)';

  return (
    <div className="relative flex h-[100dvh] w-full flex-col overflow-hidden bg-[#100918] text-[#F5F2EB]">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(88,28,135,0.28)_0%,rgba(14,8,22,0.97)_78%)]" />

      {/* Header */}
      <header className="relative z-30 flex items-center justify-between gap-2 border-b border-white/10 bg-[#150C20]/95 px-3 py-2 sm:px-5 short:py-1 short:px-2.5">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
          <span className="rounded bg-purple-500/25 border border-purple-400/45 px-2 py-0.5 text-[11px] font-bold text-purple-200 whitespace-nowrap">
            달무티 · 대통령
          </span>
          <span className="font-semibold text-xs sm:text-sm text-[#F5E0A3] truncate">{snapshot.roomName}</span>
          {snapshot.revolution && (
            <span className="inline-flex items-center gap-1 rounded bg-rose-600/80 px-2 py-0.5 text-[10px] font-extrabold text-white whitespace-nowrap">
              <Flame className="h-3 w-3" />
              <span>혁명 중</span>
            </span>
          )}
          <div className="hidden md:flex items-center gap-2 text-xs text-[#B6A8C9] whitespace-nowrap tabular-nums shrink-0">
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
            className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-[#1B1028] px-2.5 py-1.5 short:py-1 short:px-2 text-xs font-medium text-[#E4DCF0] hover:bg-white/10 whitespace-nowrap"
          >
            <BookOpen className="h-3.5 w-3.5 text-[#D4AF37]" />
            <span className="hidden sm:inline">규칙</span>
          </button>
          <button
            type="button"
            onClick={onToggleMuted}
            aria-label={muted ? '효과음 켜기' : '효과음 끄기'}
            className="rounded-lg border border-white/15 bg-[#1B1028] p-1.5 short:p-1 text-[#E4DCF0] hover:bg-white/10"
          >
            {muted ? <VolumeX className="h-4 w-4 text-rose-400" /> : <Volume2 className="h-4 w-4 text-[#D4AF37]" />}
          </button>
          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="테이블 설정"
            className="rounded-lg border border-white/15 bg-[#1B1028] p-1.5 short:p-1 text-[#E4DCF0] hover:bg-white/10"
          >
            <Settings className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Main Arena + Side Guide */}
      <div className="relative z-10 flex flex-1 min-h-0 overflow-hidden">
        <main className="flex flex-1 flex-col justify-between gap-2 short:gap-1 p-2.5 sm:p-4 short:p-2 min-h-0 min-w-0">
          {/* Seats Row */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 short:grid-cols-6 gap-2 short:gap-1.5 shrink-0">
            {snapshot.seats.map((seat, idx) => {
              if (!seat) {
                return (
                  <div
                    key={idx}
                    className="flex items-center justify-center gap-1.5 rounded-xl border border-dashed border-white/15 bg-[#180E24]/70 px-2 py-2 short:py-1"
                  >
                    {snapshot.youSeatIndex === -1 && (
                      <button
                        type="button"
                        onClick={() => onSitDown(idx)}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#E4DCF0] hover:text-white whitespace-nowrap"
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
              const badge = titleBadgeStyle(seat.title ?? seat.prevTitle);
              const reaction = reactions[idx];

              return (
                <div
                  key={idx}
                  className={`relative rounded-xl border px-2.5 py-2 short:px-2 short:py-1 transition-all ${
                    seat.title === '대통령'
                      ? 'border-[#D4AF37] bg-[#2D1F14]/90 ring-2 ring-[#D4AF37]'
                      : seat.isTurn
                        ? 'border-purple-400 bg-[#271540]/95 ring-2 ring-purple-400/75'
                        : seat.finishOrder !== null
                          ? 'border-emerald-400/40 bg-[#122620]/85'
                          : seat.passedThisTrick
                            ? 'border-white/10 bg-[#150D1E]/75 opacity-65'
                            : 'border-white/12 bg-[#180E24]/92'
                  }`}
                >
                  {reaction && (
                    <div className="animate-reaction-bubble pointer-events-none absolute -bottom-7 left-1/2 -translate-x-1/2 z-30 rounded-lg border border-[#D4AF37]/50 bg-[#150C20] px-2 py-0.5 text-[10px] font-semibold text-[#F5E0A3] shadow-lg whitespace-nowrap">
                      {reaction.text}
                    </div>
                  )}
                  {seat.isTurn && (
                    <div className="absolute inset-x-1 top-0 h-[2.5px] overflow-hidden rounded-t-xl bg-white/10">
                      <div className="h-full bg-purple-400" style={{ width: `${Math.round(turnProgress * 100)}%` }} />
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
                        className="rounded p-0.5 text-[#9B8AA8] hover:text-rose-300"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    )}
                  </div>

                  <div className="mt-1 short:mt-0.5 flex items-center justify-between gap-1 text-xs sm:text-[13px] tabular-nums">
                    <span className="font-mono-num font-bold text-[#D8CCE8]">{seat.chips.toLocaleString()}</span>
                    <span className="font-bold text-[#F5E0A3] whitespace-nowrap">
                      {seat.finishOrder !== null ? `${seat.finishOrder}등` : `🃏 ${seat.handCount}장`}
                    </span>
                  </div>

                  <div className="mt-1 flex items-center justify-between gap-1">
                    {badge ? (
                      <span className={`rounded border px-1.5 py-[1px] text-[9px] font-bold whitespace-nowrap ${badge.cls}`}>
                        {badge.text}
                      </span>
                    ) : (
                      <span />
                    )}
                    {seat.lastActionText && (
                      <span className="truncate text-[10px] font-semibold text-purple-200">
                        {seat.lastActionText}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Center Trick Felt */}
          <div className="relative flex flex-1 min-h-0 flex-col items-center justify-center rounded-2xl border-2 border-[#D4AF37]/35 bg-gradient-to-b from-[#231238]/85 to-[#13091F]/95 px-4 py-3 short:py-1.5 shadow-2xl overflow-y-auto">
            {snapshot.phase === 'WAITING' ? (
              <div className="flex flex-col items-center text-center max-w-sm">
                <Crown className="h-9 w-9 short:h-6 short:w-6 text-[#D4AF37]" />
                <h2 className="mt-2 short:mt-1 text-lg short:text-sm font-bold text-white">
                  {playableCount < 2 ? '친구를 기다리는 중입니다' : '달무티 · 대통령 준비 완료'}
                </h2>
                <p className="mt-1 short:hidden text-xs text-[#C4B7D6]">
                  손패를 가장 먼저 터는 사람이 대통령! 2장·3장·4장 묶음과 조커, 포카드 혁명으로 역전하세요.
                </p>
                <div className="mt-4 short:mt-2 flex items-center gap-2">
                  {isHost && hasEmptySeat && (
                    <button
                      type="button"
                      onClick={() => onAddBot()}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-[#271540] px-3 py-2 short:py-1.5 text-xs font-semibold text-white"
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
              <div className="animate-callout-pop flex flex-col items-center gap-2 short:gap-1 max-w-md w-full rounded-xl border border-[#D4AF37]/60 bg-[#170D24]/95 px-5 py-3.5 short:px-4 short:py-2 shadow-2xl max-h-full overflow-y-auto">
                <div className="text-sm sm:text-base font-extrabold text-[#F5E0A3]">
                  {snapshot.lastEventBanner ?? '라운드 종료!'}
                </div>
                <div className="w-full space-y-1">
                  {[...snapshot.seats]
                    .filter((s): s is NonNullable<typeof s> => Boolean(s && s.inRound))
                    .sort((a, b) => (a.finishOrder ?? 99) - (b.finishOrder ?? 99))
                    .map((s) => (
                      <div key={s.playerId} className="flex items-center justify-between text-xs px-2 py-0.5 rounded bg-white/5">
                        <span className="font-semibold text-white">
                          {s.finishOrder}위 · {s.name} ({s.title})
                        </span>
                        <span
                          className={`font-mono-num font-bold ${
                            s.chipDelta > 0 ? 'text-emerald-300' : s.chipDelta < 0 ? 'text-rose-300' : 'text-white/60'
                          }`}
                        >
                          {s.chipDelta > 0 ? `+${s.chipDelta.toLocaleString()}` : s.chipDelta.toLocaleString()}
                        </span>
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
                    <span>다음 판 바로 시작 (세금 교환)</span>
                  </button>
                )}
              </div>
            ) : (
              <>
                {snapshot.lastEventBanner && (
                  <div className="mb-2 short:mb-1 rounded-lg border border-[#D4AF37]/40 bg-black/50 px-3 py-1 text-xs font-semibold text-[#F5E0A3] text-center">
                    {snapshot.lastEventBanner}
                  </div>
                )}

                {snapshot.currentTrick ? (
                  <div
                    key={`trick-${trickBurstSeq}`}
                    className={`relative flex flex-col items-center gap-2 short:gap-1 ${
                      trickBurstSeq > 0 ? 'animate-table-thud' : ''
                    }`}
                  >
                    {trickBurstSeq > 0 && (
                      <ImpactBurst
                        burstKey={trickBurstSeq}
                        label={snapshot.revolution ? '혁명!' : snapshot.currentTrick.cards.length >= 2 ? '딱!' : '착!'}
                        tone="gold"
                        heavy={snapshot.currentTrick.cards.length >= 2 || snapshot.revolution}
                      />
                    )}
                    <div className="text-xs font-semibold text-purple-200">
                      {snapshot.currentTrick.playerName} ·{' '}
                      <strong className="text-[#F5E0A3]">{snapshot.currentTrick.labelKo}</strong>
                    </div>
                    <div className="flex items-center justify-center gap-2">
                      {snapshot.currentTrick.cards.map((c, idx) => (
                        <div
                          key={c.id}
                          className="animate-tile-slam"
                          style={{ animationDelay: `${idx * 45}ms` }}
                        >
                          <PresidentCardView card={c} size="md" fourColor={fourColor} />
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="rounded-xl border border-dashed border-[#D4AF37]/40 bg-black/40 px-5 py-3 text-center">
                    <div className="text-xs sm:text-sm font-bold text-[#F5E0A3]">새 턴 선(리드)!</div>
                    <div className="text-[11px] text-[#C8BBE0] mt-0.5">
                      같은 숫자 1~4장을 자유롭게 선택해 내세요
                    </div>
                  </div>
                )}

                {snapshot.paused && (
                  <div className="mt-2 inline-flex items-center gap-1 rounded-lg border border-amber-400/50 bg-black/80 px-3 py-1 text-xs font-bold text-amber-300">
                    <Pause className="h-3.5 w-3.5" />
                    <span>일시정지됨</span>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Hero Hand Area */}
          {heroSeat && heroSeat.hand && heroSeat.hand.length > 0 && snapshot.phase === 'PLAYING' && (
            <section className="rounded-xl border border-white/12 bg-[#160C22]/92 px-2.5 sm:px-3 py-2 short:py-1 shadow-xl shrink-0">
              <div className="mb-1 short:mb-0.5 flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-[#F5E0A3] whitespace-nowrap">
                  내 손패 ({heroSeat.hand.length}장)
                  <span className="hidden sm:inline">
                    {snapshot.revolution ? ' · 혁명 서열 (3 최강)' : ' · 약→강 (3 → 2 → 조커)'}
                  </span>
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
                  heroSeat.hand.length > 18 && (
                    <span className="sm:hidden text-[10px] font-medium text-[#C8BBE0] whitespace-nowrap">
                      ← 밀어서 보기 →
                    </span>
                  )
                )}
              </div>
              <div className="relative">
                <div
                  data-president-hand="true"
                  className={`flex items-center overflow-x-auto pb-2 pt-2.5 short:pt-1 px-0.5 sm:px-1 hand-scrollbar ${
                    heroSeat.hand.length >= 16
                      ? '-space-x-[25px] sm:space-x-0 sm:gap-2'
                      : heroSeat.hand.length >= 13
                        ? '-space-x-[22px] sm:space-x-0 sm:gap-2'
                        : heroSeat.hand.length >= 10
                          ? '-space-x-4 sm:space-x-0 sm:gap-2'
                          : heroSeat.hand.length >= 7
                            ? '-space-x-3 sm:space-x-0 sm:gap-2'
                            : 'gap-1.5 sm:gap-2 justify-center sm:justify-start'
                  }`}
                >
                  {heroSeat.hand.map((card) => {
                    const isSelected = selectedIds.includes(card.id);
                    return (
                      <div
                        key={card.id}
                        className={`relative shrink-0 transition-all ${
                          isSelected ? 'z-20' : 'hover:z-10'
                        }`}
                      >
                        <PresidentCardView
                          card={card}
                          size="hand"
                          fourColor={fourColor}
                          selected={isSelected}
                          clickable={isHeroTurn}
                          onClick={() => toggleCard(card.id)}
                        />
                      </div>
                    );
                  })}
                </div>
                {heroSeat.hand.length > 18 && (
                  <div className="pointer-events-none sm:hidden absolute inset-y-0 right-0 w-6 bg-gradient-to-l from-[#160C22]/90 to-transparent" />
                )}
              </div>
            </section>
          )}
        </main>

        <SideRankingsPanel gameType="president" currentHandHint={sideHint} variant="crimson" />
      </div>

      {/* Bottom Action Dock (fixed height prevents layout jump on turn changes) */}
      <footer className="relative z-30 h-[126px] sm:h-[68px] short:h-[52px] shrink-0 overflow-hidden border-t border-white/10 bg-[#150C20]/96 px-3 py-2 short:py-1.5 sm:px-6">
        <div className="mx-auto flex h-full max-w-6xl flex-col justify-between gap-2 sm:flex-row sm:items-center sm:justify-between short:flex-row short:items-center short:justify-between">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            <button
              type="button"
              onClick={() => setDrawerOpen((v) => !v)}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-white/15 bg-[#221433] px-3 py-1.5 short:py-1 text-xs font-semibold text-[#E4DCF0] hover:bg-white/10 whitespace-nowrap"
            >
              <MessageSquare className="h-3.5 w-3.5" />
              <span>채팅 · 기록</span>
            </button>
            {QUICK_REACTIONS.slice(0, 3).map((txt, idx) => (
              <button
                key={txt}
                type="button"
                onClick={() => onSendReaction(txt)}
                className={`${idx === 2 ? 'hidden sm:inline-flex' : 'inline-flex'} shrink-0 short:hidden rounded-lg border border-white/10 bg-[#1D112C] px-2 py-1.5 text-[11px] text-[#E4DCF0] hover:border-[#D4AF37]/40 whitespace-nowrap`}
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
            <div className="flex flex-wrap items-center justify-center sm:justify-end gap-2 short:gap-1.5">
              <button
                type="button"
                data-president-auto="true"
                disabled={validMoves.length === 0}
                onClick={handleAutoRecommend}
                className="inline-flex items-center gap-1 rounded-lg border border-purple-400/40 bg-purple-950/60 px-3 py-2 short:py-1 text-xs font-semibold text-purple-200 hover:bg-purple-900/70 disabled:opacity-35 whitespace-nowrap"
              >
                <Sparkles className="h-3.5 w-3.5 text-[#D4AF37]" />
                <span>자동 추천</span>
              </button>

              {selectedIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedIds([])}
                  className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-[#201230] px-2.5 py-2 short:py-1 text-xs text-[#C8BBE0] hover:bg-white/10 whitespace-nowrap"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>해제</span>
                </button>
              )}

              {snapshot.currentTrick && (
                <button
                  type="button"
                  data-president-pass="true"
                  onClick={() => {
                    pokerSound.unlock();
                    setSelectedIds([]);
                    onPass();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-[#2C1A40] px-4 py-2 short:py-1 text-xs sm:text-sm short:text-xs font-bold text-[#E4DCF0] hover:bg-[#3B2256] whitespace-nowrap"
                >
                  <SkipForward className="h-3.5 w-3.5" />
                  <span>패스</span>
                </button>
              )}

              <button
                type="button"
                data-president-play="true"
                disabled={!selectionCheck?.valid}
                onClick={() => {
                  if (!selectionCheck?.valid) return;
                  pokerSound.unlock();
                  lastHeroPlayAtRef.current = Date.now();
                  pokerSound.playCardSlam(selectedCards.length, selectedCards.length >= 3);
                  onPlayCards(selectedIds);
                  setSelectedIds([]);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#D4AF37] px-5 py-2 short:py-1 text-xs sm:text-sm short:text-xs font-extrabold text-[#09120E] shadow-lg hover:bg-[#E2BE4C] active:scale-95 transition-transform disabled:opacity-35 whitespace-nowrap"
              >
                <span>카드 내기 ({selectedIds.length}장)</span>
              </button>
            </div>
          ) : (
            <div className="flex min-h-[38px] short:min-h-0 items-center justify-center sm:justify-end text-xs text-[#B6A8C9] whitespace-nowrap">
              {snapshot.phase === 'WAITING'
                ? '호스트가 시작하면 54장의 카드를 분배합니다.'
                : snapshot.phase === 'ROUND_END'
                  ? '잠시 후 세금 교환과 함께 다음 판이 시작됩니다.'
                  : `${snapshot.seats[snapshot.currentTurnIndex]?.name ?? '상대'}의 차례입니다...`}
            </div>
          )}
        </div>
      </footer>

      {drawerOpen && (
        <aside className="fixed right-3 bottom-16 short:bottom-12 z-40 flex h-72 short:h-56 w-80 max-w-[92vw] flex-col rounded-xl border border-[#D4AF37]/30 bg-[#150C20]/96 shadow-2xl">
          <div className="flex items-center justify-between border-b border-white/10 px-3 py-2">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setDrawerTab('chat')}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold ${
                  drawerTab === 'chat' ? 'bg-[#D4AF37] text-[#09120E]' : 'text-[#B6A8C9]'
                }`}
              >
                채팅
              </button>
              <button
                type="button"
                onClick={() => setDrawerTab('log')}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold ${
                  drawerTab === 'log' ? 'bg-[#D4AF37] text-[#09120E]' : 'text-[#B6A8C9]'
                }`}
              >
                진행 기록
              </button>
            </div>
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              className="rounded p-1 text-[#B6A8C9] hover:text-white"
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
                          : 'text-[#C8BBE0]'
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
                className="flex-1 rounded-lg border border-white/15 bg-[#0D0614] px-2.5 py-1.5 text-xs text-white focus:border-[#D4AF37] focus:outline-none"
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
