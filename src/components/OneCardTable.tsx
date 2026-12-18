import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Bot,
  Flame,
  MessageSquare,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Send,
  Settings,
  UserPlus,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import { formatOneCardLabel, SUIT_LABEL_KO } from '../games/onecard';
import type { OneCardCard } from '../games/onecard';
import type { OneCardSnapshot } from '../games/snapshotTypes';
import type { SeatReaction, Suit } from '../poker/types';
import { pokerSound } from '../utils/sound';
import { PlayingCard } from './PlayingCard';
import { SideRankingsPanel } from './SideRankingsPanel';
import { ImpactBurst } from './TactileEffects';

interface OneCardTableProps {
  snapshot: OneCardSnapshot;
  reactions: Record<number, SeatReaction>;
  fourColor: boolean;
  muted: boolean;
  onToggleMuted: () => void;
  onOpenRankings: () => void;
  onOpenSettings: () => void;
  onPlayCard: (cardId: string) => void;
  onDrawCard: () => void;
  onPickSuit: (suit: Suit) => void;
  onCallOneCard: () => void;
  onSitDown: (seatIndex: number) => void;
  onAddBot: (seatIndex?: number) => void;
  onRemoveBot: (seatIndex: number) => void;
  onStartGame: () => void;
  onNextHand: () => void;
  onRebuy: () => void;
  onSendChat: (text: string) => void;
  onSendReaction: (text: string) => void;
}

const QUICK_REACTIONS = ['⚡ 원카드!', '🔥 공격 받아라!', '🛡️ 방어 성공', '😱 조커 살려줘'];

const SUIT_CHOICES: { suit: Suit; symbol: string; label: string; cls: string }[] = [
  { suit: 's', symbol: '♠', label: '스페이드', cls: 'border-slate-300/60 bg-slate-900/90 text-white hover:border-[#F5E0A3]' },
  { suit: 'h', symbol: '♥', label: '하트', cls: 'border-rose-400/70 bg-rose-950/85 text-rose-200 hover:border-rose-300' },
  { suit: 'd', symbol: '♦', label: '다이아', cls: 'border-sky-400/70 bg-sky-950/85 text-sky-200 hover:border-sky-300' },
  { suit: 'c', symbol: '♣', label: '클로버', cls: 'border-emerald-400/70 bg-emerald-950/85 text-emerald-200 hover:border-emerald-300' },
];

const OneCardCardView: React.FC<{
  card: OneCardCard;
  size?: 'sm' | 'md' | 'lg' | 'hand';
  fourColor?: boolean;
  highlighted?: boolean;
  dimmed?: boolean;
  clickable?: boolean;
  onClick?: () => void;
}> = ({ card, size = 'md', fourColor = false, highlighted = false, dimmed = false, clickable = false, onClick }) => {
  if (card.suit === 'JOKER') {
    const isColor = card.rank === 'CJ';
    const dimCls =
      size === 'sm'
        ? 'w-12 h-[68px] rounded-[6px]'
        : size === 'lg'
          ? 'w-[64px] h-[92px] sm:w-[76px] sm:h-[108px] rounded-[10px]'
          : size === 'hand'
            ? 'w-[42px] h-[60px] sm:w-[68px] sm:h-[96px] rounded-[7px] sm:rounded-[8px]'
            : 'w-[60px] h-[84px] sm:w-[68px] sm:h-[96px] rounded-[8px]';
    const node = (
      <div
        className={`relative flex flex-col items-center justify-between p-1.5 border select-none transition-transform duration-150 ${dimCls} ${
          isColor
            ? 'bg-gradient-to-b from-[#4B1237] via-[#260922] to-[#0E0518] border-amber-300/80'
            : 'bg-gradient-to-b from-[#1F242D] via-[#11151B] to-[#07090C] border-slate-300/70'
        } ${
          highlighted
            ? 'ring-2 ring-[#F5E0A3] -translate-y-2 shadow-[0_10px_24px_rgba(245,224,163,0.45)]'
            : 'shadow-[0_8px_18px_rgba(0,0,0,0.55)]'
        } ${dimmed ? 'opacity-45 saturate-50' : ''} ${clickable ? 'cursor-pointer hover:-translate-y-1.5' : ''}`}
        aria-label={isColor ? '컬러 조커 (+7)' : '흑백 조커 (+5)'}
      >
        <span className={`self-start text-[9px] font-black ${isColor ? 'text-amber-300' : 'text-slate-200'}`}>
          {isColor ? '+7' : '+5'}
        </span>
        <div className="flex flex-col items-center">
          <svg viewBox="0 0 36 36" className="h-7 w-7" aria-hidden="true">
            <path
              d="M6 26L10 13L18 19L26 13L30 26H6Z"
              fill={isColor ? '#FACC15' : '#CBD5E1'}
              stroke={isColor ? '#F43F5E' : '#475569'}
              strokeWidth="1.5"
            />
            <circle cx="10" cy="11" r="2.2" fill={isColor ? '#F43F5E' : '#94A3B8'} />
            <circle cx="18" cy="8" r="2.5" fill={isColor ? '#38BDF8' : '#E2E8F0'} />
            <circle cx="26" cy="11" r="2.2" fill={isColor ? '#34D399' : '#94A3B8'} />
          </svg>
          <span className={`text-[8px] font-black tracking-wider ${isColor ? 'text-[#FFF4D2]' : 'text-slate-200'}`}>
            JOKER
          </span>
        </div>
        <span className={`self-end text-[9px] font-black ${isColor ? 'text-rose-300' : 'text-slate-300'}`}>
          {isColor ? '컬러' : '흑백'}
        </span>
      </div>
    );

    if (clickable && onClick) {
      return (
        <button type="button" onClick={onClick} className="focus:outline-none">
          {node}
        </button>
      );
    }
    return node;
  }

  const cardNode = (
    <PlayingCard
      card={{ suit: card.suit, rank: card.rank as Exclude<typeof card.rank, 'BJ' | 'CJ'> }}
      size={size}
      fourColor={fourColor}
      highlighted={highlighted}
      dimmed={dimmed}
      className={clickable ? 'cursor-pointer hover:-translate-y-1.5' : ''}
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

export const OneCardTable: React.FC<OneCardTableProps> = ({
  snapshot,
  reactions,
  fourColor,
  muted,
  onToggleMuted,
  onOpenRankings,
  onOpenSettings,
  onPlayCard,
  onDrawCard,
  onPickSuit,
  onCallOneCard,
  onSitDown,
  onAddBot,
  onRemoveBot,
  onStartGame,
  onNextHand,
  onRebuy,
  onSendChat,
  onSendReaction,
}) => {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<'chat' | 'log'>('chat');
  const [chatText, setChatText] = useState('');
  const [burstCue, setBurstCue] = useState<{
    key: number;
    label: string;
    tone: 'gold' | 'emerald' | 'crimson' | 'orange';
    heavy?: boolean;
  } | null>(null);
  const lastSoundSeqRef = useRef<number>(0);

  useEffect(() => {
    const ev = snapshot.lastSoundEvent;
    if (!ev || ev.seq <= lastSoundSeqRef.current) return;
    lastSoundSeqRef.current = ev.seq;

    if (ev.kind === 'deal') {
      pokerSound.playCardDeal(0);
    } else if (ev.kind === 'play') {
      pokerSound.playCardSlam(1, false);
    } else if (ev.kind === 'attack') {
      pokerSound.playOneCardAttackStack(Math.max(1, snapshot.attackTier));
      setBurstCue({
        key: ev.seq,
        label: `공격 +${snapshot.attackPending}!`,
        tone: 'crimson',
        heavy: true,
      });
    } else if (ev.kind === 'draw') {
      pokerSound.playCardFlip(0);
    } else if (ev.kind === 'onecard') {
      pokerSound.playOneCardShout();
      setBurstCue({ key: ev.seq, label: '원카드!! ⚡', tone: 'gold', heavy: true });
    } else if (ev.kind === 'penalty') {
      pokerSound.playBlackjackBust();
      setBurstCue({ key: ev.seq, label: '벌칙 드로우!', tone: 'orange', heavy: true });
    } else if (ev.kind === 'jump') {
      pokerSound.playSpecialCallout();
      setBurstCue({ key: ev.seq, label: 'J 점프!', tone: 'emerald' });
    } else if (ev.kind === 'reverse') {
      pokerSound.playSpecialCallout();
      setBurstCue({ key: ev.seq, label: 'Q 리버스 ↺', tone: 'gold' });
    } else if (ev.kind === 'suit') {
      pokerSound.playScoreChime(false);
    } else if (ev.kind === 'win') {
      pokerSound.playWinFanfare();
      setBurstCue({ key: ev.seq, label: `${snapshot.winnerName ?? ''} 승리!`, tone: 'gold', heavy: true });
    }
  }, [snapshot.lastSoundEvent, snapshot.attackTier, snapshot.attackPending, snapshot.winnerName]);

  const isHost = snapshot.hostId === snapshot.youPlayerId;
  const mySeat = snapshot.youSeatIndex >= 0 ? snapshot.seats[snapshot.youSeatIndex] : null;
  const isMyTurn =
    snapshot.phase === 'PLAYING' &&
    snapshot.youSeatIndex >= 0 &&
    snapshot.currentTurnIndex === snapshot.youSeatIndex;
  const needsSuitPick =
    snapshot.phase === 'SUIT_PICK' &&
    snapshot.youSeatIndex >= 0 &&
    snapshot.pendingSuitSeatIndex === snapshot.youSeatIndex;

  const canCatchSomeone =
    snapshot.phase === 'PLAYING' &&
    snapshot.oneCardVulnerableSeatIndex >= 0 &&
    snapshot.oneCardVulnerableSeatIndex !== snapshot.youSeatIndex;
  const canCallSelf =
    snapshot.phase === 'PLAYING' &&
    Boolean(mySeat && mySeat.inRound && !mySeat.busted && mySeat.hand && mySeat.hand.length <= 2 && !mySeat.calledOneCard);

  const playableSet = useMemo(() => new Set(snapshot.playableCardIds), [snapshot.playableCardIds]);
  const activeSeatsCount = useMemo(() => snapshot.seats.filter(Boolean).length, [snapshot.seats]);

  const myHandHint = useMemo(() => {
    if (snapshot.attackPending > 0) return `공격 누적 +${snapshot.attackPending}장!`;
    if (snapshot.declaredSuit) return SUIT_LABEL_KO[snapshot.declaredSuit];
    return null;
  }, [snapshot.attackPending, snapshot.declaredSuit]);

  const handleChatSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = chatText.trim();
    if (!clean) return;
    onSendChat(clean);
    setChatText('');
  };

  return (
    <div className="relative flex h-[100dvh] w-full overflow-hidden bg-[#09050B] text-[#F5F2EB] select-none">
      <div className="relative flex flex-1 min-w-0 flex-col justify-between overflow-hidden">
        {/* Velvet OneCard Mat Backdrop */}
        <div className="pointer-events-none absolute inset-0">
          <img
            src="/src/assets/images/onecard_casino_mat_1797466304277.jpg"
            alt="원카드 카지노 테이블"
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover object-center opacity-45"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#0E070D]/88 via-[#110B14]/65 to-[#08050A]/96" />
        </div>

        {/* Top Bar */}
        <header className="relative z-20 flex items-center justify-between gap-2 border-b border-rose-400/20 bg-[#120912]/88 px-3 py-2 sm:px-5 backdrop-blur-md">
          <div className="flex items-center gap-2 min-w-0">
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-rose-400/45 bg-rose-950/70 px-2.5 py-1 text-xs font-extrabold text-rose-200 whitespace-nowrap">
              <span>🃏</span>
              <span>원카드</span>
            </span>
            <div className="min-w-0">
              <div className="truncate text-xs sm:text-sm font-bold text-white">{snapshot.roomName}</div>
              <div className="text-[10px] sm:text-[11px] text-[#9AA8A0] tabular-nums truncate">
                방 #{snapshot.roomId} · R{snapshot.handNumber} · 장당 {snapshot.ante.toLocaleString()}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {isHost && (snapshot.phase === 'WAITING' || snapshot.phase === 'ROUND_END') && (
              <button
                type="button"
                onClick={snapshot.phase === 'WAITING' ? onStartGame : onNextHand}
                disabled={activeSeatsCount < 2}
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
              className="rounded-lg border border-white/15 bg-[#1B101C] p-2 text-[#D4DDD8] hover:border-rose-400/50"
            >
              <MessageSquare className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onOpenRankings}
              aria-label="원카드 규칙 보기"
              className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-[#1B101C] px-2.5 py-2 text-xs font-semibold text-[#F5E0A3]"
            >
              <BookOpen className="h-4 w-4" />
              <span className="hidden sm:inline">규칙</span>
            </button>
            <button
              type="button"
              onClick={onToggleMuted}
              aria-label={muted ? '소리 켜기' : '음소거'}
              className="rounded-lg border border-white/15 bg-[#1B101C] p-2 text-[#D4DDD8]"
            >
              {muted ? <VolumeX className="h-4 w-4 text-rose-400" /> : <Volume2 className="h-4 w-4 text-[#D4AF37]" />}
            </button>
            <button
              type="button"
              onClick={onOpenSettings}
              aria-label="테이블 설정"
              className="rounded-lg border border-white/15 bg-[#1B101C] p-2 text-[#D4DDD8]"
            >
              <Settings className="h-4 w-4" />
            </button>
          </div>
        </header>

        {/* Main Board */}
        <main className="relative z-10 flex flex-1 flex-col items-center justify-between overflow-y-auto px-3 py-2.5 sm:px-6 sm:py-4">
          {/* Players Strip */}
          <section
            aria-label="참가자 목록"
            className="grid w-full max-w-5xl grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6"
          >
            {snapshot.seats.map((seat, idx) => {
              if (!seat) {
                return (
                  <div
                    key={`oc-empty-${idx}`}
                    className="flex flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-white/15 bg-black/30 p-2 text-center"
                  >
                    <span className="text-[10px] text-[#8D9C94]">빈 자리 #{idx + 1}</span>
                    <div className="flex gap-1">
                      {snapshot.youSeatIndex < 0 && (
                        <button
                          type="button"
                          onClick={() => onSitDown(idx)}
                          className="rounded bg-[#D4AF37] px-2 py-1 text-[10px] font-bold text-[#09120E]"
                        >
                          앉기
                        </button>
                      )}
                      {isHost && (
                        <button
                          type="button"
                          onClick={() => onAddBot(idx)}
                          className="rounded border border-white/15 bg-white/5 px-2 py-1 text-[10px] text-white"
                        >
                          +AI
                        </button>
                      )}
                    </div>
                  </div>
                );
              }
              const isMe = idx === snapshot.youSeatIndex;
              const isVulnerable = snapshot.oneCardVulnerableSeatIndex === idx;
              return (
                <div
                  key={seat.playerId}
                  className={`relative rounded-xl border p-2 transition-all ${
                    seat.isTurn
                      ? 'border-[#F5E0A3] bg-rose-950/75 ring-2 ring-[#F5E0A3]/70 shadow-lg'
                      : isMe
                        ? 'border-emerald-400/50 bg-[#121D19]/85'
                        : 'border-white/12 bg-[#160D17]/80'
                  }`}
                >
                  {reactions[idx] && (
                    <div className="pointer-events-none absolute -top-2.5 right-1 z-30 rounded-full border border-[#D4AF37]/60 bg-[#1E1307] px-2 py-0.5 text-[10px] font-bold text-[#FFF4D2]">
                      {reactions[idx].text}
                    </div>
                  )}
                  <div className="flex items-center justify-between gap-1">
                    <span className="truncate text-xs font-bold text-white">
                      {seat.name}
                      {isMe ? ' (나)' : ''}
                    </span>
                    {isHost && seat.isBot && snapshot.phase === 'WAITING' && (
                      <button
                        type="button"
                        onClick={() => onRemoveBot(idx)}
                        aria-label={`${seat.name} 제거`}
                        className="text-[#9AA8A0] hover:text-rose-300"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                  <div className="mt-1 flex items-center justify-between text-[11px]">
                    <span className="font-mono-num text-[#F5E0A3]">{seat.chips.toLocaleString()}</span>
                    <span
                      className={`rounded px-1.5 py-0.5 font-extrabold tabular-nums ${
                        seat.busted
                          ? 'bg-rose-500/30 text-rose-200'
                          : seat.handCount === 1
                            ? 'bg-amber-400 text-[#1B0D06] animate-pulse'
                            : 'bg-white/10 text-white'
                      }`}
                    >
                      {seat.busted ? '파산' : `${seat.handCount}장`}
                    </span>
                  </div>
                  <div className="mt-1 flex items-center justify-between gap-1 text-[10px] text-[#BCC7C1]">
                    <span className="truncate">{seat.lastActionText ?? '대기'}</span>
                    {(seat.calledOneCard || isVulnerable) && (
                      <span
                        className={`rounded px-1 font-black ${
                          isVulnerable ? 'bg-rose-500 text-white' : 'bg-[#D4AF37] text-[#09120E]'
                        }`}
                      >
                        {isVulnerable ? '미선언!' : '원카드!'}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </section>

          {/* Center Discard & Draw Arena */}
          <section className="relative my-3 flex w-full max-w-2xl flex-col items-center justify-center rounded-2xl border border-[#D4AF37]/30 bg-[#140A16]/82 p-4 sm:p-5 shadow-2xl">
            {burstCue && (
              <ImpactBurst
                burstKey={burstCue.key}
                label={burstCue.label}
                tone={burstCue.tone}
                heavy={burstCue.heavy}
              />
            )}

            {/* Status Badges */}
            <div className="flex flex-wrap items-center justify-center gap-2 text-xs">
              <span className="rounded-lg border border-white/15 bg-black/40 px-2.5 py-1 font-bold text-[#F5E0A3]">
                {snapshot.direction === 1 ? '↻ 시계 방향' : '↺ 역방향'}
              </span>
              {snapshot.declaredSuit && (
                <span className="rounded-lg border border-emerald-400/45 bg-emerald-950/60 px-2.5 py-1 font-extrabold text-emerald-100">
                  현재 무늬: {SUIT_LABEL_KO[snapshot.declaredSuit]}
                </span>
              )}
              {snapshot.attackPending > 0 && (
                <span className="inline-flex items-center gap-1 rounded-lg border border-rose-400 bg-rose-600/35 px-3 py-1 font-black text-rose-100 animate-pulse">
                  <Flame className="h-3.5 w-3.5" />
                  <span>누적 공격 +{snapshot.attackPending}장!</span>
                </span>
              )}
            </div>

            {snapshot.lastEventBanner && (
              <p className="mt-2 text-center text-xs sm:text-sm font-semibold text-[#EADCC0]">
                {snapshot.lastEventBanner}
              </p>
            )}

            {/* Draw Pile + Top Card + OneCard Button */}
            <div className="mt-4 flex flex-wrap items-center justify-center gap-5 sm:gap-8">
              <button
                type="button"
                data-oc-draw="true"
                disabled={!isMyTurn}
                onClick={onDrawCard}
                className={`group relative flex flex-col items-center gap-1.5 rounded-xl p-1 transition-transform ${
                  isMyTurn ? 'cursor-pointer hover:-translate-y-1 active:scale-95' : 'opacity-85'
                }`}
                aria-label={snapshot.attackPending > 0 ? `공격 ${snapshot.attackPending}장 받기` : '카드 1장 뽑기'}
              >
                <div key={snapshot.deckCount} className="animate-deck-pop">
                  <PlayingCard faceDown size="lg" />
                </div>
                <span className="rounded-md border border-[#D4AF37]/40 bg-[#0D1A14] px-2.5 py-0.5 text-[11px] font-bold text-[#F5E0A3] tabular-nums">
                  덱 {snapshot.deckCount}장 {isMyTurn ? (snapshot.attackPending > 0 ? `(+${snapshot.attackPending} 받기)` : '(클릭 드로우)') : ''}
                </span>
              </button>

              <div className="flex flex-col items-center gap-1.5">
                {snapshot.topCard ? (
                  <div key={`${snapshot.topCard.id}-${snapshot.handNumber}-${snapshot.deckCount}`} className="animate-tile-slam">
                    <OneCardCardView card={snapshot.topCard} size="lg" fourColor={fourColor} />
                  </div>
                ) : (
                  <div className="h-[108px] w-[76px] rounded-xl border border-dashed border-white/25 bg-black/30" />
                )}
                <span className="text-[11px] font-bold text-[#C4CEC8]">
                  {snapshot.topCard ? `바닥: ${formatOneCardLabel(snapshot.topCard)}` : '게임 대기 중'}
                </span>
              </div>

              {(canCatchSomeone || canCallSelf) && (
                <button
                  type="button"
                  data-oc-shout="true"
                  onClick={onCallOneCard}
                  className={`inline-flex min-h-[48px] items-center gap-1.5 rounded-2xl border-2 px-4 py-2.5 text-sm font-black shadow-xl active:scale-95 transition-transform ${
                    canCatchSomeone
                      ? 'border-rose-300 bg-rose-600 text-white animate-bounce'
                      : 'border-[#FFF4D2] bg-gradient-to-r from-[#D4AF37] to-[#F59E0B] text-[#09120E] animate-pulse'
                  }`}
                >
                  <Zap className="h-4 w-4 fill-current" />
                  <span>{canCatchSomeone ? '🚨 원카드 잡기!' : '⚡ 원카드 외치기!'}</span>
                </button>
              )}
            </div>
          </section>

          {/* My Hand Cards Dock */}
          {mySeat && (
            <section
              aria-label="내 손패"
              className="w-full max-w-5xl rounded-2xl border border-white/12 bg-[#0E0710]/90 p-3 shadow-xl"
            >
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-white">내 손패 ({mySeat.handCount}장)</span>
                  {isMyTurn && (
                    <span className="rounded bg-emerald-500/25 px-2 py-0.5 text-[11px] font-extrabold text-emerald-200">
                      내 차례 · 낼 카드를 선택하세요
                    </span>
                  )}
                </div>
                {isMyTurn && (
                  <button
                    type="button"
                    onClick={onDrawCard}
                    className={`min-h-[38px] rounded-lg px-3.5 py-1.5 text-xs font-extrabold shadow ${
                      snapshot.attackPending > 0
                        ? 'bg-rose-600 text-white hover:bg-rose-500'
                        : 'border border-[#D4AF37]/50 bg-[#1B1206] text-[#F5E0A3] hover:bg-[#2A1C0A]'
                    }`}
                  >
                    {snapshot.attackPending > 0
                      ? `공격 ${snapshot.attackPending}장 받기`
                      : '낼 카드 없음 (1장 뽑기)'}
                  </button>
                )}
              </div>

              <div
                data-onecard-hand="true"
                className={`flex items-center overflow-x-auto pb-1.5 pt-2 px-0.5 sm:px-1 hand-scrollbar ${
                  (mySeat.hand?.length ?? 0) >= 16
                    ? '-space-x-[25px] sm:space-x-0 sm:gap-2'
                    : (mySeat.hand?.length ?? 0) >= 13
                      ? '-space-x-[22px] sm:space-x-0 sm:gap-2'
                      : (mySeat.hand?.length ?? 0) >= 10
                        ? '-space-x-4 sm:space-x-0 sm:gap-2'
                        : (mySeat.hand?.length ?? 0) >= 7
                          ? '-space-x-3 sm:space-x-0 sm:gap-2'
                          : 'gap-1.5 sm:gap-2 justify-center sm:justify-start'
                }`}
              >
                {mySeat.hand && mySeat.hand.length > 0 ? (
                  mySeat.hand.map((card) => {
                    const playable = isMyTurn && playableSet.has(card.id);
                    return (
                      <div key={card.id} className="relative shrink-0 hover:z-10">
                        <OneCardCardView
                          card={card}
                          size="hand"
                          fourColor={fourColor}
                          highlighted={playable}
                          dimmed={isMyTurn && !playable}
                          clickable={playable}
                          onClick={playable ? () => onPlayCard(card.id) : undefined}
                        />
                      </div>
                    );
                  })
                ) : (
                  <div className="py-4 text-xs text-[#8D9C94]">
                    {snapshot.phase === 'WAITING' ? '게임 시작 버튼을 누르면 카드가 배부됩니다.' : '카드가 없습니다.'}
                  </div>
                )}
              </div>
            </section>
          )}
        </main>

        {/* Bottom Reactions & Controls */}
        <footer className="relative z-20 flex flex-wrap items-center justify-between gap-2 border-t border-rose-400/20 bg-[#120912]/94 px-3 py-2 sm:px-5 backdrop-blur-md">
          {snapshot.paused ? (
            <div className="flex w-full items-center justify-center gap-2 py-1 text-xs font-bold text-amber-200">
              <Pause className="h-4 w-4" />
              <span>일시정지 중</span>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-1.5">
                {QUICK_REACTIONS.map((txt) => (
                  <button
                    key={txt}
                    type="button"
                    onClick={() => onSendReaction(txt)}
                    className="rounded-lg border border-white/12 bg-[#1D101E] px-2.5 py-1.5 text-[11px] font-semibold text-[#D4DDD8] hover:border-rose-400/45"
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
                    className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/60 bg-emerald-500/20 px-3 py-1.5 text-xs font-bold text-emerald-200"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>칩 충전</span>
                  </button>
                )}
                {isHost && (snapshot.phase === 'WAITING' || snapshot.phase === 'ROUND_END') && (
                  <button
                    type="button"
                    onClick={snapshot.phase === 'WAITING' ? onStartGame : onNextHand}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#D4AF37] px-3.5 py-2 text-xs font-extrabold text-[#09120E]"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>{snapshot.phase === 'WAITING' ? '게임 시작' : '다음 라운드'}</span>
                  </button>
                )}
              </div>
            </>
          )}
        </footer>

        {/* 7 Suit Picker Modal */}
        {needsSuitPick && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="바꿀 무늬 선택"
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          >
            <div className="w-full max-w-sm rounded-2xl border border-[#D4AF37]/50 bg-[#140A16] p-5 text-center shadow-2xl">
              <h2 className="text-lg font-extrabold text-[#F5E0A3]">7 카드 발동! 바꿀 무늬를 선택하세요</h2>
              <p className="mt-1 text-xs text-[#C4CEC8]">다음 플레이어는 선택한 무늬나 같은 숫자만 낼 수 있습니다.</p>
              <div className="mt-4 grid grid-cols-2 gap-3">
                {SUIT_CHOICES.map((opt) => (
                  <button
                    key={opt.suit}
                    type="button"
                    data-pick-suit={opt.suit}
                    onClick={() => onPickSuit(opt.suit)}
                    className={`flex min-h-[58px] items-center justify-center gap-2 rounded-xl border-2 text-base font-extrabold shadow-lg active:scale-95 transition-all ${opt.cls}`}
                  >
                    <span className="text-2xl">{opt.symbol}</span>
                    <span>{opt.label}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Drawer */}
        {drawerOpen && (
          <aside className="absolute right-0 top-12 bottom-14 z-30 flex w-72 sm:w-80 flex-col border-l border-rose-400/30 bg-[#120912]/96 shadow-2xl backdrop-blur-md">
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
                  로그
                </button>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="닫기"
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
                      <span>{m.text}</span>
                    </div>
                  ))
                : snapshot.handLogs.map((l) => (
                    <div key={l.id} className="text-[11px] text-[#BCC7C1] border-b border-white/5 pb-1">
                      {l.text}
                    </div>
                  ))}
            </div>
            {drawerTab === 'chat' && (
              <form onSubmit={handleChatSubmit} className="flex gap-1.5 border-t border-white/10 p-2.5">
                <input
                  type="text"
                  value={chatText}
                  onChange={(e) => setChatText(e.target.value)}
                  placeholder="메시지 입력..."
                  className="flex-1 min-w-0 rounded-lg border border-white/15 bg-black/50 px-2.5 py-1.5 text-xs text-white focus:border-[#D4AF37] focus:outline-none"
                />
                <button type="submit" aria-label="전송" className="rounded-lg bg-[#D4AF37] px-2.5 py-1.5 text-[#09120E]">
                  <Send className="h-3.5 w-3.5" />
                </button>
              </form>
            )}
          </aside>
        )}
      </div>

      <SideRankingsPanel gameType="onecard" currentHandHint={myHandHint} variant="crimson" />
    </div>
  );
};
