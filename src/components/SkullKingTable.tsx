import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Anchor,
  BookOpen,
  Compass,
  Crown,
  MessageSquare,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Send,
  Settings,
  Skull,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { SkullKingCard, SkullKingSuit } from '../games/skullKing';
import type { SkullKingSnapshot } from '../games/snapshotTypes';
import type { SeatReaction } from '../poker/types';
import { pokerSound } from '../utils/sound';
import { ImpactBurst } from './TactileEffects';
import { SideRankingsPanel } from './SideRankingsPanel';

interface SkullKingTableProps {
  snapshot: SkullKingSnapshot;
  reactions: Record<number, SeatReaction>;
  muted: boolean;
  onToggleMuted: () => void;
  onOpenRankings: () => void;
  onOpenSettings: () => void;
  onSubmitBid: (bid: number) => void;
  onPlayCard: (cardId: string) => void;
  onSitDown: (seatIndex: number) => void;
  onAddBot: (seatIndex?: number) => void;
  onRemoveBot: (seatIndex: number) => void;
  onStartGame: () => void;
  onNextHand: () => void;
  onRebuy: () => void;
  onSendChat: (text: string) => void;
  onSendReaction: (text: string) => void;
}

const QUICK_REACTIONS = ['요호호!', '스컬킹!', '인어 출동', '0승 각', '보너스 겟', 'gg'];

const SUIT_META: Record<
  SkullKingSuit,
  { nameKo: string; badgeCls: string; cardCls: string; accentHex: string; glyph: string }
> = {
  yellow: {
    nameKo: '노랑',
    badgeCls: 'border-amber-400/50 bg-amber-950/60 text-amber-200',
    cardCls:
      'border-amber-400/80 bg-gradient-to-b from-[#FEF08A] via-[#FDE047] to-[#F59E0B] text-[#2B1702]',
    accentHex: '#F59E0B',
    glyph: '🪙',
  },
  purple: {
    nameKo: '보라',
    badgeCls: 'border-violet-400/50 bg-violet-950/60 text-violet-200',
    cardCls:
      'border-violet-300/80 bg-gradient-to-b from-[#EDE9FE] via-[#C4B5FD] to-[#7C3AED] text-[#1D0B3A]',
    accentHex: '#8B5CF6',
    glyph: '🔮',
  },
  green: {
    nameKo: '초록',
    badgeCls: 'border-emerald-400/50 bg-emerald-950/60 text-emerald-200',
    cardCls:
      'border-emerald-300/80 bg-gradient-to-b from-[#D1FAE5] via-[#6EE7B7] to-[#059669] text-[#052E1E]',
    accentHex: '#10B981',
    glyph: '🧭',
  },
  black: {
    nameKo: '검정 (트럼프)',
    badgeCls: 'border-sky-400/55 bg-slate-900/90 text-sky-200',
    cardCls:
      'border-sky-300/75 bg-gradient-to-b from-[#1E293B] via-[#0F172A] to-[#020617] text-[#F8FAFC]',
    accentHex: '#38BDF8',
    glyph: '🏴‍☠️',
  },
};

function SkullKingCardTile({
  card,
  size = 'hand',
  playable = false,
  dimmed = false,
  onClick,
}: {
  card: SkullKingCard;
  size?: 'hand' | 'trick';
  playable?: boolean;
  dimmed?: boolean;
  onClick?: () => void;
}) {
  const sizeCls =
    size === 'trick'
      ? 'h-[88px] w-[62px] sm:h-[104px] sm:w-[74px]'
      : 'h-[84px] w-full sm:h-[106px] sm:w-[76px]';

  let cardThemeCls = '';
  let badgeText = '';
  let iconNode: React.ReactNode = null;

  if (card.kind === 'skull_king') {
    cardThemeCls =
      'border-[#FACC15] bg-gradient-to-b from-[#2A193D] via-[#120A1E] to-[#06030C] text-[#FEF08A]';
    badgeText = 'KING';
    iconNode = <Crown className="h-5 w-5 sm:h-6 sm:w-6 text-[#FACC15] drop-shadow" />;
  } else if (card.kind === 'pirate') {
    cardThemeCls =
      'border-rose-400/85 bg-gradient-to-b from-[#4C0D19] via-[#2B070E] to-[#130306] text-rose-100';
    badgeText = '해적';
    iconNode = <span className="text-lg sm:text-2xl leading-none">⚔️</span>;
  } else if (card.kind === 'mermaid') {
    cardThemeCls =
      'border-cyan-300/85 bg-gradient-to-b from-[#0E7490] via-[#155E75] to-[#083344] text-cyan-50';
    badgeText = '인어';
    iconNode = <span className="text-lg sm:text-2xl leading-none">🧜</span>;
  } else if (card.kind === 'escape') {
    cardThemeCls =
      'border-slate-300/75 bg-gradient-to-b from-[#F1F5F9] via-[#CBD5E1] to-[#94A3B8] text-slate-900';
    badgeText = '탈출';
    iconNode = <span className="text-lg sm:text-2xl leading-none">🏳️</span>;
  } else {
    const suit = SUIT_META[card.kind];
    cardThemeCls = suit.cardCls;
    badgeText = card.kind === 'black' ? '해적선' : suit.nameKo;
    iconNode = (
      <span className="font-mono-num text-xl sm:text-2xl font-black leading-none tracking-tight">
        {card.value}
      </span>
    );
  }

  return (
    <button
      type="button"
      data-sk-card-id={card.id}
      data-sk-playable={playable ? 'true' : 'false'}
      disabled={!playable}
      onClick={playable ? onClick : undefined}
      aria-label={card.labelKo}
      className={`relative flex flex-col items-center justify-between rounded-xl border-2 p-1.5 sm:p-2 shadow-lg transition-all ${sizeCls} ${cardThemeCls} ${
        playable
          ? 'cursor-pointer ring-2 ring-[#F5E0A3]/85 hover:-translate-y-1.5 hover:shadow-[0_10px_22px_rgba(245,224,163,0.35)] active:scale-95'
          : dimmed
            ? 'opacity-35 grayscale cursor-not-allowed'
            : 'cursor-default'
      }`}
    >
      <div className="flex w-full items-center justify-between text-[9px] sm:text-[10px] font-black leading-none">
        <span className="truncate">{badgeText}</span>
        <span>{card.value > 0 ? card.value : '★'}</span>
      </div>

      <div className="flex flex-1 items-center justify-center">{iconNode}</div>

      <div className="w-full truncate text-center text-[9px] sm:text-[10px] font-extrabold leading-none opacity-90">
        {card.kind === 'black' ? `검정 ${card.value}` : card.labelKo}
      </div>
    </button>
  );
}

export const SkullKingTable: React.FC<SkullKingTableProps> = ({
  snapshot,
  reactions,
  muted,
  onToggleMuted,
  onOpenRankings,
  onOpenSettings,
  onSubmitBid,
  onPlayCard,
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
    tone: 'gold' | 'crimson' | 'emerald' | 'orange';
    heavy?: boolean;
  } | null>(null);
  const lastSoundSeqRef = useRef<number>(0);

  const mySeat = snapshot.youSeatIndex >= 0 ? snapshot.seats[snapshot.youSeatIndex] : null;
  const isHost = snapshot.hostId === snapshot.youPlayerId;
  const activeSeatsCount = snapshot.seats.filter((s) => Boolean(s && s.chips > 0)).length;
  const playableSet = useMemo(() => new Set(snapshot.playableCardIds), [snapshot.playableCardIds]);

  const isMyTurnToPlay =
    !snapshot.paused &&
    snapshot.phase === 'PLAYING' &&
    snapshot.youSeatIndex >= 0 &&
    snapshot.currentTurnIndex === snapshot.youSeatIndex;

  const isMyBiddingPending =
    !snapshot.paused &&
    snapshot.phase === 'BIDDING' &&
    Boolean(mySeat && mySeat.inRound && !mySeat.bidSubmitted);

  // Sound & Burst feedback
  useEffect(() => {
    const ev = snapshot.lastSoundEvent;
    if (!ev || ev.seq === lastSoundSeqRef.current) return;
    lastSoundSeqRef.current = ev.seq;

    if (ev.kind === 'deal') {
      pokerSound.playCardDeal(0);
    } else if (ev.kind === 'bid') {
      pokerSound.playChipClick();
    } else if (ev.kind === 'play') {
      pokerSound.playCardSlam(1, false);
    } else if (ev.kind === 'special') {
      pokerSound.playSpecialCallout();
      setBurstCue({ key: ev.seq, label: '특수 카드 발동!', tone: 'crimson', heavy: true });
    } else if (ev.kind === 'trick_win') {
      pokerSound.playScoreChime(false);
      if (snapshot.lastTrick) {
        const bonusTxt = snapshot.lastTrick.bonusPoints > 0 ? ` (+${snapshot.lastTrick.bonusPoints})` : '';
        setBurstCue({
          key: ev.seq,
          label: `${snapshot.lastTrick.winnerName} 트릭 승!${bonusTxt}`,
          tone: snapshot.lastTrick.bonusPoints > 0 ? 'gold' : 'emerald',
          heavy: snapshot.lastTrick.bonusPoints > 0,
        });
      }
    } else if (ev.kind === 'round_end') {
      pokerSound.playScoreChime(true);
    } else if (ev.kind === 'match_win') {
      pokerSound.playWinFanfare();
      setBurstCue({
        key: ev.seq,
        label: `🏆 ${snapshot.winnerNames.join(', ')} 우승!`,
        tone: 'gold',
        heavy: true,
      });
    }
  }, [snapshot.lastSoundEvent, snapshot.lastTrick, snapshot.winnerNames]);

  const handleChatSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = chatText.trim();
    if (!clean) return;
    onSendChat(clean);
    setChatText('');
  };

  const myHandHint = useMemo(() => {
    if (!mySeat || !mySeat.inRound) return null;
    if (snapshot.phase === 'BIDDING') {
      return mySeat.bidSubmitted ? `내 예측: ${mySeat.bid ?? 0}승 완료` : '승수 예측 선택 중';
    }
    if (snapshot.phase === 'PLAYING') {
      const targetBid = mySeat.bid ?? 0;
      const diff = targetBid - mySeat.tricksWon;
      if (diff === 0) return `예측 적중 중! (${mySeat.tricksWon}/${targetBid}승)`;
      if (diff > 0) return `예측까지 +${diff}승 필요 (${mySeat.tricksWon}/${targetBid}승)`;
      return `예측 초과 (${mySeat.tricksWon}/${targetBid}승)`;
    }
    return `총점 ${mySeat.totalScore}점`;
  }, [mySeat, snapshot.phase]);

  const bidButtons = useMemo(
    () => Array.from({ length: Math.max(1, snapshot.roundNumber + 1) }, (_, idx) => idx),
    [snapshot.roundNumber]
  );

  return (
    <div className="relative flex h-[100dvh] w-full overflow-hidden bg-[#050E17] text-[#F5F2EB] select-none">
      <div className="relative flex flex-1 min-w-0 flex-col justify-between overflow-hidden">
        {/* Galleon Ocean Night Backdrop */}
        <div className="pointer-events-none absolute inset-0">
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(14,165,233,0.22),transparent_60%),radial-gradient(ellipse_at_bottom,rgba(212,175,55,0.16),transparent_60%)]" />
          <div className="absolute inset-0 bg-gradient-to-b from-[#040B14]/92 via-[#081726]/75 to-[#040910]/96" />
        </div>

        {/* Top Bar */}
        <header className="relative z-20 flex items-center justify-between gap-2 border-b border-sky-400/20 bg-[#071320]/90 px-3 py-2 sm:px-5 backdrop-blur-md">
          <div className="flex items-center gap-2 min-w-0">
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-sky-400/45 bg-sky-950/70 px-2.5 py-1 text-xs font-extrabold text-sky-200 whitespace-nowrap">
              <Skull className="h-3.5 w-3.5 text-[#FACC15]" />
              <span>스컬킹</span>
            </span>
            <div className="min-w-0">
              <div className="truncate text-xs sm:text-sm font-bold text-white">{snapshot.roomName}</div>
              <div className="text-[10px] sm:text-[11px] text-[#94A8B8] tabular-nums truncate">
                방 #{snapshot.roomId} · R{snapshot.roundNumber}/{snapshot.maxRounds}
                {snapshot.phase === 'PLAYING' ? ` · 트릭 ${snapshot.trickNumber}/${snapshot.roundNumber}` : ''} · 참가비{' '}
                {snapshot.ante.toLocaleString()}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {isHost && (snapshot.phase === 'WAITING' || snapshot.phase === 'GAME_OVER') && (
              <button
                type="button"
                onClick={snapshot.phase === 'WAITING' ? onStartGame : onNextHand}
                disabled={activeSeatsCount < 2}
                className="inline-flex items-center gap-1 rounded-lg bg-[#D4AF37] px-3 py-1.5 text-xs font-extrabold text-[#09120E] hover:bg-[#E2BE4C] disabled:opacity-45 whitespace-nowrap shadow-md"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                <span>{snapshot.phase === 'WAITING' ? '게임 시작' : '새 매치'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setDrawerOpen((v) => !v)}
              aria-label="채팅 및 로그"
              className="rounded-lg border border-white/15 bg-[#0C1D2E] p-2 text-[#D4DDD8] hover:border-sky-400/50"
            >
              <MessageSquare className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onOpenRankings}
              aria-label="스컬킹 규칙 보기"
              className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-[#0C1D2E] px-2.5 py-2 text-xs font-semibold text-[#F5E0A3]"
            >
              <BookOpen className="h-4 w-4" />
              <span className="hidden sm:inline">규칙</span>
            </button>
            <button
              type="button"
              onClick={onToggleMuted}
              aria-label={muted ? '소리 켜기' : '음소거'}
              className="rounded-lg border border-white/15 bg-[#0C1D2E] p-2 text-[#D4DDD8]"
            >
              {muted ? <VolumeX className="h-4 w-4 text-rose-400" /> : <Volume2 className="h-4 w-4 text-[#D4AF37]" />}
            </button>
            <button
              type="button"
              onClick={onOpenSettings}
              aria-label="테이블 설정"
              className="rounded-lg border border-white/15 bg-[#0C1D2E] p-2 text-[#D4DDD8]"
            >
              <Settings className="h-4 w-4" />
            </button>
          </div>
        </header>

        {/* Main Content */}
        <main className="relative z-10 flex flex-1 flex-col items-center justify-between overflow-y-auto px-3 py-2.5 sm:px-6 sm:py-4">
          {/* Seats / Scoreboard Strip */}
          <section
            aria-label="참가자 현황"
            className="grid w-full max-w-5xl grid-cols-2 gap-1.5 sm:gap-2 sm:grid-cols-3 lg:grid-cols-6"
          >
            {snapshot.seats.map((seat, idx) => {
              if (!seat) {
                return (
                  <div
                    key={`sk-empty-${idx}`}
                    className="flex flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-white/15 bg-black/30 p-2 text-center"
                  >
                    <span className="text-[10px] text-[#8D9C94]">빈 선실 #{idx + 1}</span>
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
              const isWinner = snapshot.phase === 'GAME_OVER' && snapshot.winnerIds.includes(seat.playerId);

              return (
                <div
                  key={seat.playerId}
                  data-sk-seat={idx}
                  className={`relative rounded-xl border p-2 transition-all ${
                    isWinner
                      ? 'border-[#FACC15] bg-amber-950/75 ring-2 ring-[#FACC15]/80 shadow-lg'
                      : seat.isTurn
                        ? 'border-[#F5E0A3] bg-sky-950/80 ring-2 ring-[#F5E0A3]/75 shadow-lg'
                        : isMe
                          ? 'border-emerald-400/50 bg-[#0A1E22]/85'
                          : 'border-white/12 bg-[#091724]/82'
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
                    {seat.isLead && (
                      <span className="rounded bg-sky-400/25 px-1 text-[9px] font-extrabold text-sky-200">
                        선
                      </span>
                    )}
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

                  <div className="mt-1 flex items-center justify-between text-[11px] tabular-nums">
                    <span className="font-mono-num text-[#F5E0A3]">{seat.totalScore}점</span>
                    <span className="text-[10px] text-[#94A8B8]">
                      {seat.chips.toLocaleString()}칩
                    </span>
                  </div>

                  <div className="mt-1 flex items-center justify-between gap-1 text-[10px] tabular-nums">
                    {snapshot.phase === 'BIDDING' ? (
                      <span
                        data-sk-bid-status={idx}
                        className={`rounded px-1.5 py-0.5 font-bold ${
                          seat.bidSubmitted
                            ? isMe
                              ? 'bg-emerald-500/25 text-emerald-200'
                              : 'bg-sky-500/25 text-sky-200'
                            : 'bg-white/10 text-amber-200'
                        }`}
                      >
                        {seat.bidSubmitted
                          ? isMe
                            ? `내 예측 ${seat.bid}승`
                            : '예측 완료'
                          : '선택 중...'}
                      </span>
                    ) : seat.inRound ? (
                      <span className="rounded bg-white/10 px-1.5 py-0.5 font-bold text-white">
                        {seat.tricksWon} / {seat.bid ?? '?'}승
                        {seat.bonusPoints > 0 ? ` (+${seat.bonusPoints})` : ''}
                      </span>
                    ) : (
                      <span className="text-[#8D9C94]">대기</span>
                    )}
                    <span className="text-[#94A8B8]">{seat.handCount}장</span>
                  </div>
                </div>
              );
            })}
          </section>

          {/* Center Trick Arena */}
          <section className="relative my-2.5 flex w-full max-w-3xl flex-col items-center justify-center rounded-2xl border border-sky-300/25 bg-[#081523]/85 p-3.5 sm:p-5 shadow-2xl">
            {burstCue && (
              <ImpactBurst
                burstKey={burstCue.key}
                label={burstCue.label}
                tone={burstCue.tone}
                heavy={burstCue.heavy}
              />
            )}

            {/* Status Badges */}
            <div className="flex flex-wrap items-center justify-center gap-1.5 text-[11px] sm:text-xs">
              <span className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-black/40 px-2.5 py-1 font-bold text-[#F5E0A3]">
                <Anchor className="h-3.5 w-3.5 text-sky-300" />
                <span>
                  라운드 {snapshot.roundNumber}/{snapshot.maxRounds}
                  {snapshot.rules.shortMode ? ' (단축)' : ''}
                </span>
              </span>
              {snapshot.phase === 'PLAYING' && (
                <span
                  className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 font-extrabold ${
                    snapshot.leadSuit
                      ? SUIT_META[snapshot.leadSuit].badgeCls
                      : 'border-white/15 bg-white/10 text-slate-200'
                  }`}
                >
                  <Compass className="h-3.5 w-3.5" />
                  <span>
                    리드 수트:{' '}
                    {snapshot.leadSuit
                      ? `${SUIT_META[snapshot.leadSuit].glyph} ${SUIT_META[snapshot.leadSuit].nameKo}`
                      : '자유 리드'}
                  </span>
                </span>
              )}
              {snapshot.pot > 0 && (
                <span className="rounded-lg border border-[#D4AF37]/40 bg-[#1B1306] px-2.5 py-1 font-mono-num font-bold text-[#F5E0A3]">
                  우승 상금 {snapshot.pot.toLocaleString()}
                </span>
              )}
            </div>

            {snapshot.lastEventBanner && (
              <p className="mt-2 text-center text-xs sm:text-sm font-semibold text-[#DDEAF4]">
                {snapshot.lastEventBanner}
              </p>
            )}

            {/* Active Phase Display */}
            {snapshot.phase === 'WAITING' && (
              <div className="mt-4 flex flex-col items-center gap-2 py-4 text-center">
                <Skull className="h-10 w-10 text-[#FACC15]" />
                <p className="text-xs sm:text-sm text-[#BCCBD6]">
                  2~6인이 함께 즐길 수 있습니다. 인어 &gt; 스컬킹 &gt; 해적 삼각 상성에 주의하세요!
                </p>
                {isHost && (
                  <button
                    type="button"
                    onClick={onStartGame}
                    disabled={activeSeatsCount < 2}
                    className="mt-1 inline-flex items-center gap-1.5 rounded-xl bg-[#D4AF37] px-5 py-2.5 text-sm font-extrabold text-[#09120E] shadow-lg hover:bg-[#E2BE4C] disabled:opacity-45"
                  >
                    <Play className="h-4 w-4 fill-current" />
                    <span>스컬킹 출항하기</span>
                  </button>
                )}
              </div>
            )}

            {snapshot.phase === 'BIDDING' && (
              <div className="mt-3 w-full max-w-lg rounded-xl border border-sky-400/35 bg-[#06101B]/90 p-3.5 text-center">
                <div className="flex items-center justify-center gap-1.5 text-sm font-extrabold text-sky-200">
                  <Sparkles className="h-4 w-4 text-[#FACC15]" />
                  <span>{snapshot.roundNumber}라운드 비공개 승수 예측</span>
                </div>
                {isMyBiddingPending ? (
                  <>
                    <p className="mt-1 text-xs text-[#9AB0C2]">
                      내 패 {mySeat?.handCount ?? 0}장을 보고 이번 라운드에 몇 트릭을 이길지 선택하세요.
                    </p>
                    <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                      {bidButtons.map((n) => (
                        <button
                          key={n}
                          type="button"
                          data-sk-bid={n}
                          onClick={() => onSubmitBid(n)}
                          className={`min-h-[44px] min-w-[46px] rounded-xl border-2 px-3 py-1.5 text-sm font-black transition-all active:scale-95 ${
                            n === 0
                              ? 'border-amber-400/70 bg-amber-950/60 text-amber-200 hover:bg-amber-900/70'
                              : 'border-sky-400/70 bg-sky-950/70 text-white hover:bg-sky-800/80'
                          }`}
                        >
                          {n}승
                        </button>
                      ))}
                    </div>
                  </>
                ) : (
                  <p className="mt-2 text-xs font-semibold text-emerald-300">
                    {mySeat?.bidSubmitted
                      ? `내 예측 (${mySeat.bid ?? 0}승) 제출 완료! 다른 선원들의 선택을 기다리는 중...`
                      : '다른 플레이어들이 승수를 선택하고 있습니다...'}
                  </p>
                )}
              </div>
            )}

            {snapshot.phase === 'PLAYING' && (
              <div className="mt-3 w-full">
                {snapshot.currentTrick.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-4 text-center">
                    <div className="text-xs sm:text-sm font-bold text-[#B8CAD8]">
                      {snapshot.currentTurnIndex === snapshot.youSeatIndex
                        ? '내 선(리드)입니다! 원하는 카드를 내세요.'
                        : `${snapshot.seats[snapshot.currentTurnIndex]?.name ?? '플레이어'}님이 리드 카드를 고르는 중...`}
                    </div>
                    {snapshot.lastTrick && (
                      <div className="mt-2 rounded-lg border border-amber-400/35 bg-amber-950/40 px-3 py-1 text-[11px] text-amber-200">
                        직전 트릭 승자: <strong>{snapshot.lastTrick.winnerName}</strong> ({snapshot.lastTrick.winningCard.labelKo})
                        {snapshot.lastTrick.bonusPoints > 0 ? ` · 보너스 +${snapshot.lastTrick.bonusPoints}` : ''}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center justify-center gap-2.5 sm:gap-4 py-1">
                    {snapshot.currentTrick.map((entry) => (
                      <div key={entry.card.id} className="flex flex-col items-center gap-1 animate-tile-slam">
                        <SkullKingCardTile card={entry.card} size="trick" />
                        <span className="max-w-[76px] truncate rounded bg-black/50 px-1.5 py-0.5 text-[10px] font-bold text-[#DDEAF4]">
                          {entry.playerName}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {(snapshot.phase === 'ROUND_END' || snapshot.phase === 'GAME_OVER') && (
              <div className="mt-3 w-full max-w-xl rounded-xl border border-[#D4AF37]/45 bg-[#06101B]/92 p-3 sm:p-4">
                <div className="flex items-center justify-between border-b border-white/10 pb-2">
                  <h3 className="text-xs sm:text-sm font-extrabold text-[#F5E0A3]">
                    {snapshot.phase === 'GAME_OVER'
                      ? `🏆 최종 순위 (${snapshot.maxRounds}라운드 완료)`
                      : `📊 ${snapshot.roundNumber}라운드 정산`}
                  </h3>
                  {snapshot.phase === 'ROUND_END' && (
                    <span className="text-[10px] text-sky-300">곧 다음 라운드가 시작됩니다...</span>
                  )}
                </div>
                <div className="mt-2 space-y-1.5 text-xs">
                  {(snapshot.phase === 'GAME_OVER'
                    ? [...snapshot.seats]
                        .filter((s): s is NonNullable<typeof s> => Boolean(s))
                        .sort((a, b) => b.totalScore - a.totalScore)
                        .map((s) => ({
                          seatIndex: s.seatIndex,
                          playerName: s.name,
                          bid: s.bid ?? 0,
                          tricksWon: s.tricksWon,
                          bonusPoints: s.bonusPoints,
                          roundDelta: s.lastRoundDelta,
                          totalScore: s.totalScore,
                        }))
                    : snapshot.roundSummaries
                  ).map((row, rankIdx) => (
                    <div
                      key={row.seatIndex}
                      className="flex items-center justify-between gap-2 rounded-lg border border-white/8 bg-white/5 px-2.5 py-1.5 tabular-nums"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        {snapshot.phase === 'GAME_OVER' && (
                          <span className="font-black text-[#FACC15]">#{rankIdx + 1}</span>
                        )}
                        <span className="truncate font-bold text-white">{row.playerName}</span>
                        <span className="text-[10px] text-[#94A8B8]">
                          예측 {row.bid} / {row.tricksWon}승
                          {row.bonusPoints > 0 ? ` (+${row.bonusPoints})` : ''}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          className={`font-bold ${
                            row.roundDelta >= 0 ? 'text-emerald-300' : 'text-rose-300'
                          }`}
                        >
                          {row.roundDelta >= 0 ? `+${row.roundDelta}` : row.roundDelta}
                        </span>
                        <span className="font-mono-num font-black text-[#F5E0A3]">
                          {row.totalScore}점
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>

          {/* My Hand Dock (Responsive 5-col grid on mobile -> zero clipping for 10 cards!) */}
          {mySeat && (
            <section
              aria-label="내 손패"
              className="w-full max-w-5xl rounded-2xl border border-white/12 bg-[#06111D]/92 p-2.5 sm:p-3.5 shadow-xl"
            >
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-white">내 손패 ({mySeat.handCount}장)</span>
                  {isMyTurnToPlay && (
                    <span className="rounded bg-emerald-500/25 px-2 py-0.5 text-[11px] font-extrabold text-emerald-200">
                      내 차례 · 낼 수 있는 카드만 밝게 표시됩니다
                    </span>
                  )}
                  {isMyBiddingPending && (
                    <span className="rounded bg-sky-500/25 px-2 py-0.5 text-[11px] font-extrabold text-sky-200">
                      손패를 보고 위에서 승수를 예측하세요
                    </span>
                  )}
                </div>
                {mySeat.bid !== null && (
                  <span className="rounded border border-[#D4AF37]/40 bg-[#1B1306] px-2 py-0.5 text-[11px] font-bold text-[#F5E0A3]">
                    내 목표: {mySeat.tricksWon} / {mySeat.bid}승
                  </span>
                )}
              </div>

              {mySeat.hand && mySeat.hand.length > 0 ? (
                <div
                  data-sk-hand="true"
                  className="grid grid-cols-5 gap-1.5 sm:flex sm:flex-wrap sm:justify-center sm:gap-2"
                >
                  {mySeat.hand.map((card) => {
                    const playable = isMyTurnToPlay && playableSet.has(card.id);
                    const dimmed = isMyTurnToPlay && !playableSet.has(card.id);
                    return (
                      <SkullKingCardTile
                        key={card.id}
                        card={card}
                        size="hand"
                        playable={playable}
                        dimmed={dimmed}
                        onClick={playable ? () => onPlayCard(card.id) : undefined}
                      />
                    );
                  })}
                </div>
              ) : (
                <div className="py-3 text-center text-xs text-[#8D9C94]">
                  {snapshot.phase === 'WAITING'
                    ? '게임 시작 버튼을 누르면 카드가 배부됩니다.'
                    : '이번 라운드 카드를 모두 사용했습니다.'}
                </div>
              )}
            </section>
          )}
        </main>

        {/* Bottom Footer */}
        <footer className="relative z-20 flex flex-wrap items-center justify-between gap-2 border-t border-sky-400/20 bg-[#071320]/94 px-3 py-2 sm:px-5 backdrop-blur-md">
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
                    className="rounded-lg border border-white/12 bg-[#0D1E2F] px-2.5 py-1.5 text-[11px] font-semibold text-[#D4DDD8] hover:border-sky-400/45"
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
                {isHost && (snapshot.phase === 'WAITING' || snapshot.phase === 'GAME_OVER') && (
                  <button
                    type="button"
                    onClick={snapshot.phase === 'WAITING' ? onStartGame : onNextHand}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#D4AF37] px-3.5 py-2 text-xs font-extrabold text-[#09120E]"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>{snapshot.phase === 'WAITING' ? '게임 시작' : '새 매치 시작'}</span>
                  </button>
                )}
              </div>
            </>
          )}
        </footer>

        {/* Chat & Log Drawer */}
        {drawerOpen && (
          <aside className="absolute right-0 top-12 bottom-14 z-30 flex w-72 sm:w-80 flex-col border-l border-sky-400/30 bg-[#071320]/96 shadow-2xl backdrop-blur-md">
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

      <SideRankingsPanel gameType="skull_king" currentHandHint={myHandHint} variant="emerald" />
    </div>
  );
};
