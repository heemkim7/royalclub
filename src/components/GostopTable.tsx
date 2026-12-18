import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Bot,
  MessageSquare,
  Pause,
  Play,
  RefreshCw,
  Send,
  Settings,
  Sparkles,
  UserPlus,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { GOSTOP_BOMB_PASS_CARD_ID } from '../games/gostop';
import type { HwatuCard } from '../games/hwatuDeck';
import type { GostopPublicSeat, GostopSnapshot } from '../games/snapshotTypes';
import type { SeatReaction } from '../poker/types';
import { pokerSound } from '../utils/sound';
import { HwatuCardView } from './HwatuCardView';
import { SideRankingsPanel } from './SideRankingsPanel';
import { FlipHwatu3D, ImpactBurst } from './TactileEffects';

interface GostopTableProps {
  snapshot: GostopSnapshot;
  reactions: Record<number, SeatReaction>;
  muted: boolean;
  onToggleMuted: () => void;
  onOpenRankings: () => void;
  onOpenSettings: () => void;
  onPlayCard: (cardId: string, callShake?: boolean) => void;
  onChooseFloor: (floorCardId: string) => void;
  onDecision: (decision: 'GO' | 'STOP') => void;
  onSitDown: (seatIndex: number) => void;
  onAddBot: (seatIndex?: number) => void;
  onRemoveBot: (seatIndex: number) => void;
  onStartGame: () => void;
  onNextHand: () => void;
  onRebuy: () => void;
  onSendChat: (text: string) => void;
  onSendReaction: (text: string) => void;
}

const QUICK_REACTIONS = ['🔥 쓰리고!', '👏 나이스!', '😅 피박 조심', '👍 한판 더'];

export const GostopTable: React.FC<GostopTableProps> = ({
  snapshot,
  reactions,
  muted,
  onToggleMuted,
  onOpenRankings,
  onOpenSettings,
  onPlayCard,
  onChooseFloor,
  onDecision,
  onSitDown,
  onAddBot,
  onRemoveBot,
  onStartGame,
  onNextHand,
  onRebuy,
  onSendChat,
  onSendReaction,
}) => {
  const [hoveredMonth, setHoveredMonth] = useState<number | null>(null);
  const [wantShake, setWantShake] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<'chat' | 'log'>('chat');
  const [chatText, setChatText] = useState('');
  const [deckFlipSeq, setDeckFlipSeq] = useState(0);
  const [tableThudSeq, setTableThudSeq] = useState(0);
  const [floorBurst, setFloorBurst] = useState<{ month: number; seq: number; label: string; heavy: boolean } | null>(null);
  const [recentCapturedIds, setRecentCapturedIds] = useState<Set<string>>(() => new Set());
  const [recentFlippedFloorIds, setRecentFlippedFloorIds] = useState<Set<string>>(() => new Set());

  const prevSnapRef = useRef<GostopSnapshot | null>(null);
  const prevHeroTurnRef = useRef(false);
  const lastHeroPlayAtRef = useRef(0);
  const lastSoundSeqRef = useRef(0);
  const prevTurnSeatRef = useRef<number | null>(null);
  const flipTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const burstClearTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const isHost = snapshot.hostId === snapshot.youPlayerId;
  const heroSeat = snapshot.youSeatIndex >= 0 ? snapshot.seats[snapshot.youSeatIndex] : null;
  const hasEmptySeat = snapshot.seats.some((s) => s === null);
  const playableCount = snapshot.seats.filter((s) => s && s.chips > 0).length;
  const isHeroTurn = snapshot.turnSeatIndex !== -1 && snapshot.turnSeatIndex === snapshot.youSeatIndex;

  const opponentSeats = useMemo(() => {
    const out: { seatIndex: number; seat: GostopPublicSeat | null }[] = [];
    for (let i = 0; i < snapshot.maxSeats; i++) {
      if (i === snapshot.youSeatIndex) continue;
      out.push({ seatIndex: i, seat: snapshot.seats[i] ?? null });
    }
    return out;
  }, [snapshot.maxSeats, snapshot.seats, snapshot.youSeatIndex]);

  const floorByMonth = useMemo(() => {
    const groups = new Map<number, HwatuCard[]>();
    for (const c of snapshot.floor) {
      const list = groups.get(c.month) ?? [];
      list.push(c);
      groups.set(c.month, list);
    }
    return Array.from(groups.entries()).sort((a, b) => a[0] - b[0]);
  }, [snapshot.floor]);

  const floorMonthSet = useMemo(() => new Set(snapshot.floor.map((c) => c.month)), [snapshot.floor]);

  const bombableMonths = useMemo(() => {
    const set = new Set<number>();
    if (!snapshot.rules?.enableBomb || !heroSeat?.hand) return set;
    const counts = new Map<number, number>();
    for (const c of heroSeat.hand) counts.set(c.month, (counts.get(c.month) ?? 0) + 1);
    counts.forEach((cnt, m) => {
      if (cnt === 3 && floorMonthSet.has(m)) set.add(m);
    });
    return set;
  }, [heroSeat?.hand, floorMonthSet, snapshot.rules?.enableBomb]);

  const shakeableMonths = useMemo(() => {
    if (!heroSeat?.hand) return new Set<number>();
    const counts = new Map<number, number>();
    for (const c of heroSeat.hand) counts.set(c.month, (counts.get(c.month) ?? 0) + 1);
    const set = new Set<number>();
    counts.forEach((cnt, m) => {
      if (cnt === 3 && !bombableMonths.has(m)) set.add(m);
    });
    return set;
  }, [heroSeat?.hand, bombableMonths]);

  useEffect(() => {
    setWantShake(false);
  }, [snapshot.handNumber, snapshot.turnSeatIndex]);

  useEffect(() => {
    return () => {
      if (flipTimerRef.current) clearTimeout(flipTimerRef.current);
      if (burstClearTimerRef.current) clearTimeout(burstClearTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const prev = prevSnapRef.current;
    prevSnapRef.current = snapshot;
    if (!prev) {
      lastSoundSeqRef.current = snapshot.lastSoundEvent?.seq ?? 0;
      prevTurnSeatRef.current = snapshot.turnSeatIndex;
      if (snapshot.handNumber >= 1 && snapshot.phase !== 'WAITING') {
        pokerSound.playHwatuDeal(6);
        if (isHeroTurn && snapshot.phase !== 'ROUND_END') {
          pokerSound.playTurnAlert();
        }
      }
      return;
    }

    // Track newly landed floor cards & newly captured hero cards for tactile animations
    const prevFloorIds = new Set(prev.floor.map((c) => c.id));
    const addedFloor = snapshot.floor.filter((c) => !prevFloorIds.has(c.id));
    const prevCapturedIds = new Set([
      ...(prev.seats[snapshot.youSeatIndex]?.captured.gwang ?? []),
      ...(prev.seats[snapshot.youSeatIndex]?.captured.animal ?? []),
      ...(prev.seats[snapshot.youSeatIndex]?.captured.ribbon ?? []),
      ...(prev.seats[snapshot.youSeatIndex]?.captured.pi ?? []),
    ].map((c) => c.id));
    const curSeat = snapshot.youSeatIndex >= 0 ? snapshot.seats[snapshot.youSeatIndex] : null;
    const addedCaptured = curSeat
      ? [
          ...curSeat.captured.gwang,
          ...curSeat.captured.animal,
          ...curSeat.captured.ribbon,
          ...curSeat.captured.pi,
        ]
          .filter((c) => !prevCapturedIds.has(c.id))
          .map((c) => c.id)
      : [];

    if (addedCaptured.length > 0 && snapshot.handNumber === prev.handNumber) {
      setRecentCapturedIds(new Set(addedCaptured));
      setTimeout(() => setRecentCapturedIds(new Set()), 680);
    }

    if (snapshot.handNumber > prev.handNumber) {
      lastSoundSeqRef.current = snapshot.lastSoundEvent?.seq ?? 0;
      setFloorBurst(null);
      setRecentFlippedFloorIds(new Set());
      pokerSound.playHwatuDeal(6);
      pokerSound.playChipSweep();
    } else {
      const soundEv = snapshot.lastSoundEvent;
      if (soundEv && soundEv.seq > lastSoundSeqRef.current) {
        lastSoundSeqRef.current = soundEv.seq;
        const heroJustActed =
          soundEv.seatIndex === snapshot.youSeatIndex &&
          Date.now() - lastHeroPlayAtRef.current < 550;
        if (flipTimerRef.current) clearTimeout(flipTimerRef.current);
        if (soundEv.handSound && !heroJustActed) {
          if (soundEv.handSound === 'match') pokerSound.playHwatuMatch(false);
          else pokerSound.playHwatuToss(false);
        }

        const anyMatch = soundEv.handSound === 'match' || soundEv.flipSound === 'match';
        if (anyMatch) {
          setTableThudSeq((s) => s + 1);
        }
        if (addedFloor.length > 0) {
          const targetMonth = addedFloor[addedFloor.length - 1].month;
          setFloorBurst({
            month: targetMonth,
            seq: soundEv.seq,
            label: anyMatch ? '짝!' : '착!',
            heavy: anyMatch,
          });
          if (soundEv.flipSound) {
            setRecentFlippedFloorIds(new Set([addedFloor[addedFloor.length - 1].id]));
          }
          if (burstClearTimerRef.current) clearTimeout(burstClearTimerRef.current);
          burstClearTimerRef.current = setTimeout(() => {
            setFloorBurst(null);
            setRecentFlippedFloorIds(new Set());
          }, 560);
        }

        if (soundEv.flipSound) {
          setDeckFlipSeq((s) => s + 1);
          const delay = soundEv.handSound ? 195 : 135;
          flipTimerRef.current = setTimeout(() => {
            pokerSound.playCardFlip();
            if (soundEv.flipSound === 'match') pokerSound.playHwatuMatch(true);
            else pokerSound.playHwatuToss(false);
          }, delay);
        }
      }
    }

    const activeTurn = snapshot.phase !== 'WAITING' && snapshot.phase !== 'ROUND_END';
    if (activeTurn && snapshot.turnSeatIndex !== prevTurnSeatRef.current) {
      prevTurnSeatRef.current = snapshot.turnSeatIndex;
      if (!isHeroTurn && snapshot.turnSeatIndex >= 0) {
        pokerSound.playTurnPass();
      }
    } else if (!activeTurn) {
      prevTurnSeatRef.current = snapshot.turnSeatIndex;
    }

    if (snapshot.lastEventBanner && snapshot.lastEventBanner !== prev.lastEventBanner) {
      const heavyBanner = /(폭탄|따닥|싹쓸|판쓸|쓰리고|포고|쪽|뻑)/.test(snapshot.lastEventBanner);
      if (heavyBanner) {
        pokerSound.playHwatuBomb();
        setTableThudSeq((s) => s + 1);
      }
      pokerSound.playSpecialCallout();
    }

    if (snapshot.phase === 'ROUND_END' && prev.phase !== 'ROUND_END') {
      if (snapshot.roundResult?.winnerId === snapshot.youPlayerId) {
        pokerSound.playWinFanfare();
      } else {
        pokerSound.playChipSweep();
      }
    }
  }, [snapshot, isHeroTurn]);

  useEffect(() => {
    const turnActive = isHeroTurn && snapshot.phase !== 'WAITING' && snapshot.phase !== 'ROUND_END';
    if (turnActive && !prevHeroTurnRef.current) {
      pokerSound.playTurnAlert();
    }
    prevHeroTurnRef.current = turnActive;
  }, [isHeroTurn, snapshot.phase]);

  const handlePlay = (card: HwatuCard) => {
    if (!isHeroTurn || snapshot.phase !== 'PLAY_HAND') return;
    pokerSound.unlock();
    lastHeroPlayAtRef.current = Date.now();
    const isMatch = floorMonthSet.has(card.month);
    if (isMatch) {
      pokerSound.playHwatuMatch(false);
      setTableThudSeq((s) => s + 1);
    } else {
      pokerSound.playHwatuToss(false);
    }
    setFloorBurst({
      month: card.month,
      seq: Date.now(),
      label: isMatch ? '딱!' : '착!',
      heavy: isMatch,
    });
    if (burstClearTimerRef.current) clearTimeout(burstClearTimerRef.current);
    burstClearTimerRef.current = setTimeout(() => setFloorBurst(null), 540);

    const callShake = wantShake && shakeableMonths.has(card.month);
    onPlayCard(card.id, callShake);
  };

  return (
    <div className="relative flex h-[100dvh] w-full flex-col overflow-hidden bg-[#120709] text-[#F5F2EB]">
      {/* Top HUD */}
      <header className="relative z-30 flex items-center justify-between gap-2 border-b border-white/10 bg-[#16080A]/95 px-3 py-2 sm:px-5 short:py-1 short:px-2.5">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
          <span className="rounded bg-emerald-700/35 border border-emerald-400/40 px-2 py-0.5 text-[11px] font-bold text-emerald-200 whitespace-nowrap">
            {snapshot.maxSeats === 2 ? '맞고 2인' : '고스톱 3인'}
          </span>
          <span className="font-semibold text-xs sm:text-sm text-[#F5E0A3] truncate">{snapshot.roomName}</span>
          {(snapshot.carryOverMultiplier ?? 1) > 1 && (
            <span className="rounded border border-amber-400/60 bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-extrabold text-amber-200 whitespace-nowrap">
              이월 ×{snapshot.carryOverMultiplier}
            </span>
          )}
          <div className="hidden md:flex items-center gap-2 text-xs text-[#C4A8AD] whitespace-nowrap tabular-nums shrink-0">
            <span>점당 {snapshot.pointValue.toLocaleString()}</span>
            <span>·</span>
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
            onClick={() => setDrawerOpen((v) => !v)}
            aria-label="채팅 · 기록"
            className="hidden short:inline-flex items-center gap-1 rounded-lg border border-white/15 bg-[#200C10] px-2 py-1 text-xs font-medium text-[#E8D8DC] hover:bg-white/10 whitespace-nowrap"
          >
            <MessageSquare className="h-3.5 w-3.5" />
            <span>채팅</span>
          </button>
          <button
            type="button"
            onClick={onOpenRankings}
            className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-[#200C10] px-2.5 py-1.5 short:py-1 short:px-2 text-xs font-medium text-[#E8D8DC] hover:bg-white/10 whitespace-nowrap"
          >
            <BookOpen className="h-3.5 w-3.5 text-[#D4AF37]" />
            <span className="hidden sm:inline">점수표</span>
          </button>
          <button
            type="button"
            onClick={onToggleMuted}
            aria-label={muted ? '효과음 켜기' : '효과음 끄기'}
            className="rounded-lg border border-white/15 bg-[#200C10] p-1.5 short:p-1 text-[#E8D8DC] hover:bg-white/10"
          >
            {muted ? <VolumeX className="h-4 w-4 text-rose-400" /> : <Volume2 className="h-4 w-4 text-[#D4AF37]" />}
          </button>
          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="테이블 설정"
            className="rounded-lg border border-white/15 bg-[#200C10] p-1.5 short:p-1 text-[#E8D8DC] hover:bg-white/10"
          >
            <Settings className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Main Arena + Persistent Side Score Guide */}
      <div className="relative z-10 flex flex-1 min-h-0 overflow-hidden">
        <main className="relative flex flex-1 flex-col justify-between overflow-y-auto overflow-x-hidden p-2 sm:p-4 short:p-1 gap-1.5 sm:gap-2.5 short:gap-0.5 min-h-0 min-w-0">
        {/* Background Mat Image */}
        <img
          src="/src/assets/images/seotda_hwatu_mat_1796958819963.jpg"
          alt="화투 고스톱 담요"
          referrerPolicy="no-referrer"
          className="pointer-events-none fixed sm:absolute inset-0 h-full w-full object-cover opacity-85"
        />
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(25,6,9,0.22)_0%,rgba(12,4,6,0.82)_100%)]" />

        {/* Top Opponents Row + Opponent Laid-Out Captured Cards */}
        <div className="relative z-10 mx-auto flex w-full max-w-5xl items-stretch justify-center gap-2 sm:gap-4 short:gap-2 shrink-0">
          {opponentSeats.map(({ seatIndex, seat }) => {
            if (!seat) {
              return (
                <div
                  key={seatIndex}
                  className="flex flex-1 max-w-md items-center justify-center rounded-xl border border-dashed border-white/25 bg-[#1B090C]/75 py-2.5 px-3 short:py-1 short:px-2"
                >
                  {snapshot.youSeatIndex === -1 ? (
                    <button
                      type="button"
                      onClick={() => onSitDown(seatIndex)}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#F5E0A3]"
                    >
                      <UserPlus className="h-3.5 w-3.5" />
                      <span>착석하기</span>
                    </button>
                  ) : isHost ? (
                    <button
                      type="button"
                      onClick={() => onAddBot(seatIndex)}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#C4A8AD] hover:text-[#F5E0A3]"
                    >
                      <Bot className="h-3.5 w-3.5" />
                      <span>+ AI 추가</span>
                    </button>
                  ) : (
                    <span className="text-xs text-[#7D656A]">빈 자리</span>
                  )}
                </div>
              );
            }
            const reaction = reactions[seatIndex];
            const oppGroups = [
              { key: 'gwang', label: '광', cards: seat.captured.gwang },
              { key: 'animal', label: '열', cards: seat.captured.animal },
              { key: 'ribbon', label: '띠', cards: seat.captured.ribbon },
              { key: 'pi', label: '피', cards: seat.captured.pi },
            ].filter((g) => g.cards.length > 0);

            return (
              <div
                key={seat.playerId}
                data-testid={`gostop-opp-${seatIndex}`}
                className={`relative flex-1 min-w-0 max-w-lg rounded-xl border px-2.5 py-1.5 sm:px-3 sm:py-2 short:px-2 short:py-1 shadow-lg transition-colors ${
                  seat.isTurn
                    ? 'border-[#D4AF37] bg-[#2B1016]/95 shadow-[0_0_20px_rgba(212,175,55,0.45)]'
                    : 'border-white/15 bg-[#1B090C]/90'
                }`}
              >
                {reaction && (
                  <div className="animate-reaction-bubble pointer-events-none absolute -bottom-7 left-1/2 -translate-x-1/2 z-30 rounded-lg border border-[#D4AF37]/50 bg-[#260D12] px-2.5 py-0.5 text-xs font-semibold text-[#FFF4D2] whitespace-nowrap">
                    {reaction.text}
                  </div>
                )}
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-0.5 sm:gap-1.5 short:flex-row short:items-center short:justify-between">
                  <div className="flex items-center justify-between gap-1.5 min-w-0">
                    <div className="flex items-center gap-1 min-w-0">
                      <span className="truncate text-sm sm:text-base short:text-xs font-bold text-white">{seat.name}</span>
                      {seat.goCount > 0 && (
                        <span className="rounded bg-rose-600 px-1 py-0.5 text-[9px] font-bold text-white shrink-0">
                          {seat.goCount}고
                        </span>
                      )}
                      {seat.shakeCount > 0 && (
                        <span className="rounded bg-amber-500 px-1 py-0.5 text-[9px] font-bold text-black shrink-0">
                          흔들기
                        </span>
                      )}
                    </div>
                    {isHost && seat.isBot && (
                      <button
                        type="button"
                        onClick={() => onRemoveBot(seatIndex)}
                        aria-label={`${seat.name} 제거`}
                        className="sm:hidden short:hidden rounded p-0.5 text-[#A3888E] hover:text-rose-300 shrink-0"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                  <div className="flex items-center justify-between sm:justify-end gap-1.5 shrink-0">
                    <span className="font-mono-num text-[13px] sm:text-sm short:text-xs font-extrabold text-[#F5E0A3]">
                      {seat.chips.toLocaleString()}
                    </span>
                    <div className="flex items-center gap-1">
                      <span className="rounded bg-emerald-950/80 border border-emerald-500/35 px-1.5 py-0.5 short:py-0 font-mono-num text-xs sm:text-[13px] short:text-[11px] font-bold text-emerald-300 whitespace-nowrap">
                        {seat.score.baseScore}점
                      </span>
                      <span className="text-[11px] sm:text-xs text-[#C4A8AD] whitespace-nowrap">
                        패 {seat.handCount}장
                      </span>
                      {isHost && seat.isBot && (
                        <button
                          type="button"
                          onClick={() => onRemoveBot(seatIndex)}
                          aria-label={`${seat.name} 제거`}
                          className="hidden sm:inline-flex short:inline-flex rounded p-0.5 text-[#A3888E] hover:text-rose-300"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Opponent Laid-Out Captured Cards */}
                <div
                  data-testid={`gostop-opp-captured-${seatIndex}`}
                  className="mt-1.5 short:mt-0.5 flex flex-wrap short:flex-nowrap items-center gap-1 sm:gap-2 overflow-x-auto no-scrollbar border-t border-white/10 pt-1.5 short:pt-0.5 min-h-[42px] short:min-h-[28px]"
                >
                  {oppGroups.length === 0 ? (
                    <span className="text-[10px] text-[#8F767B] whitespace-nowrap">
                      깐 패 없음 (광 0 · 열 0 · 띠 0 · 피 0)
                    </span>
                  ) : (
                    oppGroups.map((grp) => (
                      <div
                        key={grp.key}
                        className="flex items-center gap-1 rounded-md border border-white/10 bg-black/35 px-1.5 py-0.5 shrink-0"
                      >
                        <span className="text-[9px] sm:text-[10px] font-bold text-[#D4AF37] whitespace-nowrap">
                          {grp.label}
                          {grp.key === 'pi' ? seat.score.piCount : grp.cards.length}
                        </span>
                        <div className="flex items-center -space-x-2 short:-space-x-1.5">
                          {grp.cards.map((c) => (
                            <HwatuCardView key={c.id} card={c} size="2xs" />
                          ))}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Center Floor Field & Deck */}
        <div className="relative z-10 mx-auto flex w-full max-w-5xl flex-1 flex-col items-center justify-center py-1 sm:py-2 short:py-0 min-h-[112px] short:min-h-[60px]">
          {snapshot.phase === 'WAITING' ? (
            <div className="flex flex-col items-center text-center max-w-sm rounded-xl border border-[#D4AF37]/35 bg-[#1B090C]/92 px-6 py-5 short:py-3 shadow-2xl">
              <div className="text-xs font-medium text-[#D4AF37]">
                참여 인원 {snapshot.seats.filter(Boolean).length} / {snapshot.maxSeats}명
              </div>
              <h2 className="mt-1 text-lg short:text-base font-bold text-white">
                {playableCount < 2 ? '친구를 기다리는 중입니다' : '고스톱 · 맞고 준비 완료'}
              </h2>
              <div className="mt-4 short:mt-2.5 flex items-center gap-2">
                {isHost && hasEmptySeat && (
                  <button
                    type="button"
                    onClick={() => onAddBot()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-[#2C1217] px-3 py-2 text-xs font-semibold text-white"
                  >
                    <Bot className="h-3.5 w-3.5 text-[#D4AF37]" />
                    <span>AI 추가</span>
                  </button>
                )}
                {isHost && playableCount >= 2 && (
                  <button
                    type="button"
                    onClick={onStartGame}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#D4AF37] px-4 py-2 text-xs font-bold text-[#09120E]"
                  >
                    <Play className="h-3.5 w-3.5" />
                    <span>게임 시작</span>
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="relative flex w-full flex-col items-center justify-center gap-2 short:gap-1">
              {/* Callout Banner */}
              {snapshot.lastEventBanner && (
                <div
                  key={snapshot.lastEventBanner}
                  className="animate-callout-pop rounded-lg border border-amber-300/60 bg-[#2C0E14]/92 px-4 py-1 short:py-0.5 text-xs sm:text-sm short:text-[11px] font-extrabold text-amber-200 shadow-lg"
                >
                  {snapshot.lastEventBanner}
                </div>
              )}

              {/* Deck + Grouped Floor Cards */}
              <div
                key={`floor-tray-${tableThudSeq}`}
                className={`flex flex-wrap short:flex-nowrap items-center justify-center gap-3 sm:gap-5 short:gap-2.5 rounded-2xl border border-[#D4AF37]/25 bg-[#2A0B10]/55 px-3.5 py-2.5 sm:px-6 sm:py-3.5 short:px-3 short:py-1.5 shadow-inner max-w-full overflow-x-auto no-scrollbar ${
                  tableThudSeq > 0 ? 'animate-table-thud' : ''
                }`}
              >
                {/* Center Draw Pile (pops when flipped!) */}
                <div className="flex flex-col items-center gap-1 pr-3 short:pr-2 border-r border-white/15 shrink-0">
                  <div key={`deck-${deckFlipSeq}`} className={`relative ${deckFlipSeq > 0 ? 'animate-deck-pop' : ''}`}>
                    <HwatuCardView faceDown size="sm" />
                    {deckFlipSeq > 0 && (
                      <ImpactBurst burstKey={deckFlipSeq} label="뒤집!" tone="gold" />
                    )}
                    <span className="absolute -bottom-1.5 -right-1.5 whitespace-nowrap rounded-md bg-black/85 border border-[#D4AF37]/50 px-1.5 py-0.5 short:px-1 short:py-[1px] font-mono-num text-[10px] short:text-[9px] font-bold text-[#F5E0A3]">
                      {snapshot.deckCount}장
                    </span>
                  </div>
                  <span className="text-[10px] text-[#C4A8AD] mt-0.5 short:hidden">중앙 패산</span>
                </div>

                {/* Floor Month Stacks */}
                <div className="flex flex-wrap short:flex-nowrap items-center justify-center gap-1.5 sm:gap-2.5 short:gap-1.5" data-testid="gostop-floor">
                  {floorByMonth.length === 0 ? (
                    <div className="text-xs text-[#C4A8AD] py-3 short:py-1.5 px-6">바닥 패가 모두 비었습니다!</div>
                  ) : (
                    floorByMonth.map(([month, cards]) => {
                      const isMatchHover = hoveredMonth === month;
                      const isBurstHere = floorBurst?.month === month;
                      return (
                        <div
                          key={month}
                          className={`relative flex items-center -space-x-4 sm:-space-x-4 short:-space-x-3 rounded-lg p-1 short:p-0.5 transition-transform shrink-0 ${
                            isMatchHover ? 'ring-2 ring-emerald-400 bg-emerald-900/35 scale-105' : ''
                          }`}
                        >
                          {isBurstHere && floorBurst && (
                            <ImpactBurst
                              burstKey={floorBurst.seq}
                              label={floorBurst.label}
                              tone={floorBurst.heavy ? 'crimson' : 'gold'}
                              heavy={floorBurst.heavy}
                            />
                          )}
                          {cards.map((c) =>
                            recentFlippedFloorIds.has(c.id) ? (
                              <div key={c.id}>
                                <FlipHwatu3D card={c} size="sm" highlighted={isMatchHover} flipKey={`flip-${c.id}`} />
                              </div>
                            ) : (
                              <div key={c.id} className="animate-hwatu-slam">
                                <HwatuCardView card={c} size="sm" highlighted={isMatchHover} />
                              </div>
                            )
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              {snapshot.paused && (
                <div className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/50 bg-black/85 px-3 py-1 text-xs font-bold text-amber-300">
                  <Pause className="h-3.5 w-3.5" />
                  <span>일시정지됨</span>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Hero Laid-Out Captured Cards Zone ON the Hwatu Mat ("깔린 내 패") */}
        {heroSeat && snapshot.phase !== 'WAITING' && (
          <section
            aria-label="내 깔린 패"
            data-testid="gostop-hero-captured"
            className="relative z-10 mx-auto w-full max-w-5xl rounded-xl border border-[#D4AF37]/30 bg-[#25090D]/78 px-3 py-2 sm:px-4 sm:py-2.5 short:px-2 short:py-1 shadow-inner shrink-0"
          >
            <div className="flex items-center justify-between gap-2 mb-1.5 short:mb-0.5">
              <span className="text-[11px] sm:text-xs short:text-[10px] font-bold text-[#F5E0A3]">
                내 깔린 패
              </span>
              <div className="flex items-center gap-2.5 sm:gap-3 text-[11px] short:text-[10px] text-[#E8D8DC] tabular-nums">
                <span>광 {heroSeat.captured.gwang.length}</span>
                <span>열끗 {heroSeat.captured.animal.length}</span>
                <span>띠 {heroSeat.captured.ribbon.length}</span>
                <span>피 {heroSeat.score.piCount}장</span>
              </div>
            </div>

            <div className="flex flex-wrap short:flex-nowrap items-center gap-2 sm:gap-3 short:gap-1.5 overflow-x-auto no-scrollbar">
              {[
                { key: 'gwang', label: '광', cards: heroSeat.captured.gwang, count: heroSeat.captured.gwang.length },
                { key: 'animal', label: '열', cards: heroSeat.captured.animal, count: heroSeat.captured.animal.length },
                { key: 'ribbon', label: '띠', cards: heroSeat.captured.ribbon, count: heroSeat.captured.ribbon.length },
                { key: 'pi', label: '피', cards: heroSeat.captured.pi, count: heroSeat.score.piCount },
              ].map((grp) => (
                <div
                  key={grp.key}
                  className={`flex items-center gap-1.5 short:gap-1 rounded-lg border px-2 py-1 short:px-1.5 short:py-0.5 shrink-0 ${
                    grp.cards.length > 0
                      ? 'border-[#D4AF37]/35 bg-black/40'
                      : 'border-white/10 bg-black/20 opacity-65'
                  }`}
                >
                  <div className="flex flex-col items-center leading-tight pr-0.5">
                    <span className="text-[10px] sm:text-[11px] short:text-[9px] font-bold text-[#D4AF37]">
                      {grp.label}
                    </span>
                    <span className="font-mono-num text-[10px] short:text-[9px] text-white/85">
                      {grp.count}
                    </span>
                  </div>
                  {grp.cards.length > 0 ? (
                    <div className="flex items-center -space-x-2 sm:-space-x-1.5 short:-space-x-1.5">
                      {grp.cards.map((c) => (
                        <div
                          key={c.id}
                          className={recentCapturedIds.has(c.id) ? 'animate-hwatu-slam' : ''}
                        >
                          <HwatuCardView card={c} size="sm" highlighted={recentCapturedIds.has(c.id)} />
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="flex h-[74px] sm:h-[84px] short:h-[46px] w-9 sm:w-11 short:w-7 items-center justify-center rounded border border-dashed border-white/15 text-[10px] text-white/30">
                      -
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Bottom Hero Zone: Playable Hand */}
        {heroSeat && (
          <div className="relative z-20 mx-auto w-full max-w-5xl rounded-2xl border border-white/15 bg-[#19080B]/94 p-2 sm:p-3 short:p-1 short:px-2 shadow-2xl shrink-0">
            <div className="flex flex-wrap short:flex-nowrap items-center justify-between gap-2 pb-1.5 short:pb-0.5 border-b border-white/10">
              <div className="flex items-center gap-2 sm:gap-2.5 short:gap-1.5 min-w-0">
                <span className="text-sm sm:text-base short:text-xs font-bold text-[#F5E0A3] truncate">{heroSeat.name}</span>
                <span className="font-mono-num text-sm sm:text-base short:text-xs font-extrabold text-white whitespace-nowrap">
                  {heroSeat.chips.toLocaleString()}
                </span>
                <span className="rounded bg-emerald-950/80 border border-emerald-500/40 px-2 py-0.5 short:px-1.5 short:py-0 font-mono-num text-xs sm:text-[13px] short:text-[11px] font-bold text-emerald-300 whitespace-nowrap">
                  {heroSeat.score.baseScore}점
                </span>
                {isHeroTurn && snapshot.phase === 'PLAY_HAND' && (
                  <span className="rounded bg-[#D4AF37] px-2 py-0.5 short:px-1.5 short:py-0 text-[11px] short:text-[10px] font-extrabold text-[#09120E] whitespace-nowrap">
                    <span className="short:hidden">내 차례! 낼 패를 클릭하세요</span>
                    <span className="hidden short:inline">내 차례!</span>
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <span className="text-[11px] short:text-[10px] text-[#C4A8AD] whitespace-nowrap">
                  보유 패 {heroSeat.handCount}장
                </span>
                {heroSeat.chips <= 0 && (
                  <button
                    type="button"
                    onClick={onRebuy}
                    className="inline-flex items-center gap-1 rounded bg-[#10B981] px-2.5 py-1 text-[11px] font-bold text-[#052014]"
                  >
                    <RefreshCw className="h-3 w-3" />
                    <span>리바인</span>
                  </button>
                )}
              </div>
            </div>

            {/* Playable Hand Cards */}
            <div className="mt-2 short:mt-1 flex flex-wrap short:flex-nowrap items-center justify-center gap-1.5 sm:gap-2 short:gap-1 short:overflow-x-auto no-scrollbar">
              {shakeableMonths.size > 0 && isHeroTurn && snapshot.phase === 'PLAY_HAND' && (
                <button
                  type="button"
                  onClick={() => setWantShake((v) => !v)}
                  className={`mr-1 inline-flex shrink-0 items-center gap-1 rounded-lg border px-2.5 py-2 short:px-2 short:py-1 text-xs short:text-[11px] font-bold transition-colors ${
                    wantShake
                      ? 'border-amber-400 bg-amber-500/25 text-amber-200'
                      : 'border-white/20 bg-[#2C1217] text-[#E8D8DC]'
                  }`}
                >
                  <Sparkles className="h-3.5 w-3.5 text-amber-300" />
                  <span>흔들기 ×2</span>
                </button>
              )}

              {(heroSeat.bombPassCount ?? 0) > 0 && isHeroTurn && snapshot.phase === 'PLAY_HAND' && (
                <button
                  type="button"
                  data-gostop-bomb-pass="true"
                  onClick={() => {
                    pokerSound.unlock();
                    lastHeroPlayAtRef.current = Date.now();
                    pokerSound.playHwatuToss(false);
                    onPlayCard(GOSTOP_BOMB_PASS_CARD_ID, false);
                  }}
                  className="mr-1 inline-flex shrink-0 items-center gap-1 rounded-lg border border-rose-400/60 bg-rose-900/50 px-3 py-2 short:px-2 short:py-1 text-xs short:text-[11px] font-extrabold text-rose-100 hover:bg-rose-800/70 whitespace-nowrap"
                >
                  <span>💣 폭탄패 뒤집기 ({heroSeat.bombPassCount}장)</span>
                </button>
              )}

              {heroSeat.hand?.map((card) => {
                const matchesFloor = floorMonthSet.has(card.month);
                const isBombReady = bombableMonths.has(card.month);
                const canPlay = isHeroTurn && snapshot.phase === 'PLAY_HAND';
                return (
                  <div key={card.id} className="relative shrink-0">
                    {isBombReady && canPlay && (
                      <span className="pointer-events-none absolute -top-2 left-1/2 -translate-x-1/2 z-10 rounded bg-rose-600 px-1 py-[1px] text-[9px] font-extrabold text-white shadow whitespace-nowrap">
                        💣 폭탄
                      </span>
                    )}
                    <HwatuCardView
                      card={card}
                      size="md"
                      clickable={canPlay}
                      highlighted={canPlay && (matchesFloor || isBombReady)}
                      onMouseEnter={() => setHoveredMonth(card.month)}
                      onMouseLeave={() => setHoveredMonth(null)}
                      onClick={() => handlePlay(card)}
                    />
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </main>
        <SideRankingsPanel
          gameType="gostop"
          currentHandHint={heroSeat ? `${heroSeat.score.baseScore}점` : null}
          variant="crimson"
        />
      </div>

      {/* Bottom Chat & Quick Reactions Bar */}
      <footer className="relative z-30 border-t border-white/10 bg-[#16080A]/96 px-3 py-2 sm:px-5 short:hidden">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar min-w-0 flex-1">
            <button
              type="button"
              onClick={() => setDrawerOpen((v) => !v)}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-white/15 bg-[#220D11] px-2.5 py-1.5 text-xs font-semibold text-[#E8D8DC] hover:bg-white/10 whitespace-nowrap"
            >
              <MessageSquare className="h-3.5 w-3.5" />
              <span>채팅 · 기록</span>
            </button>
            {QUICK_REACTIONS.slice(0, 3).map((txt, idx) => (
              <button
                key={txt}
                type="button"
                onClick={() => onSendReaction(txt)}
                className={`${idx === 2 ? 'hidden sm:inline-flex' : 'inline-flex'} shrink-0 rounded-lg border border-white/10 bg-[#200B10] px-2 py-1 text-[11px] text-[#E8D8DC] hover:border-[#D4AF37]/40 whitespace-nowrap`}
              >
                {txt}
              </button>
            ))}
          </div>

          <div className="hidden sm:block text-[11px] text-[#C4A8AD] whitespace-nowrap">
            {isHeroTurn
              ? snapshot.phase === 'PLAY_HAND'
                ? '낼 화투패를 선택하세요'
                : snapshot.phase === 'GO_STOP_DECISION'
                  ? '고 또는 스톱을 선택하세요'
                  : '가져올 바닥 패를 선택하세요'
              : snapshot.phase === 'ROUND_END'
                ? '잠시 후 다음 판이 시작됩니다'
                : '상대방 진행 중'}
          </div>
        </div>
      </footer>

      {/* Top-level Modal Overlays (z-40 above opponents z-10, hero z-20, footer z-30) */}
      {isHeroTurn &&
        (snapshot.phase === 'CHOOSE_FLOOR_HAND' || snapshot.phase === 'CHOOSE_FLOOR_FLIP') &&
        snapshot.pending &&
        snapshot.pending.floorChoices.length > 0 && (
          <div className="fixed inset-0 z-40 flex items-center justify-center p-3 pointer-events-none">
            <div className="pointer-events-auto rounded-xl border border-[#D4AF37]/75 bg-[#1B090C]/96 px-5 py-4 short:px-4 short:py-2.5 text-center shadow-2xl max-w-[92vw]">
              <div className="text-xs sm:text-sm short:text-xs font-bold text-[#F5E0A3]">
                같은 월의 바닥 패가 2장 있습니다! 가져올 패를 선택하세요
              </div>
              <div className="mt-3 short:mt-1.5 flex items-center justify-center gap-4">
                {snapshot.pending.floorChoices.map((fc) => (
                  <HwatuCardView
                    key={fc.id}
                    card={fc}
                    size="lg"
                    clickable
                    highlighted
                    onClick={() => {
                      lastHeroPlayAtRef.current = Date.now();
                      if (snapshot.phase === 'CHOOSE_FLOOR_FLIP') {
                        pokerSound.playHwatuMatch(false);
                      } else {
                        pokerSound.playChipClick();
                      }
                      onChooseFloor(fc.id);
                    }}
                  />
                ))}
              </div>
            </div>
          </div>
        )}

      {isHeroTurn && snapshot.phase === 'GO_STOP_DECISION' && heroSeat && (
        <div className="fixed inset-0 z-40 flex items-center justify-center p-3 pointer-events-none">
          <div className="pointer-events-auto animate-callout-pop rounded-2xl border-2 border-[#D4AF37] bg-[#1D0A0E]/96 px-6 py-4 short:px-4 short:py-2.5 text-center shadow-2xl max-w-[92vw]">
            <div className="text-xs font-semibold text-emerald-300">승리 점수 달성!</div>
            <div className="mt-1 short:mt-0.5 text-xl short:text-base font-extrabold text-white font-mono-num">
              현재 {heroSeat.score.baseScore}점 {heroSeat.goCount > 0 ? `(${heroSeat.goCount}고)` : ''}
            </div>
            <div className="mt-3.5 short:mt-2 flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => {
                  pokerSound.playSpecialCallout();
                  pokerSound.speakCallout('Go!', true);
                  onDecision('GO');
                }}
                className="rounded-xl border border-amber-400/50 bg-[#3B1810] px-6 py-2.5 short:px-4 short:py-1.5 text-sm short:text-xs font-extrabold text-amber-200 hover:bg-[#522116] active:scale-95"
              >
                고 (GO!)
              </button>
              <button
                type="button"
                onClick={() => {
                  pokerSound.playWinFanfare();
                  pokerSound.speakCallout('Stop!', true);
                  onDecision('STOP');
                }}
                className="rounded-xl bg-[#D4AF37] px-6 py-2.5 short:px-4 short:py-1.5 text-sm short:text-xs font-extrabold text-[#09120E] hover:bg-[#E2BE4C] active:scale-95"
              >
                스톱 (STOP!)
              </button>
            </div>
          </div>
        </div>
      )}

      {snapshot.phase === 'ROUND_END' && snapshot.roundResult && (
        <div className="fixed inset-0 z-40 flex items-center justify-center p-3 pointer-events-none">
          <div className="pointer-events-auto animate-callout-pop flex flex-col items-center gap-2 short:gap-1 rounded-2xl border border-[#D4AF37]/60 bg-[#1B090C]/95 px-6 py-4 short:px-4 short:py-2.5 text-center shadow-2xl max-w-md w-full sm:w-auto">
            <div className="text-base sm:text-lg short:text-sm font-extrabold text-[#F5E0A3]">
              {snapshot.roundResult.reasonKo}
            </div>
            {snapshot.roundResult.multipliers.length > 0 && (
              <div className="flex flex-wrap items-center justify-center gap-1.5">
                {snapshot.roundResult.multipliers.map((m) => (
                  <span
                    key={m}
                    className="rounded bg-rose-900/60 border border-rose-400/40 px-2 py-0.5 text-[11px] font-semibold text-rose-200"
                  >
                    {m}
                  </span>
                ))}
              </div>
            )}
            {isHost && (
              <button
                type="button"
                onClick={onNextHand}
                className="mt-1 inline-flex items-center gap-1.5 rounded-lg bg-[#D4AF37] px-4 py-2 short:py-1.5 text-xs font-bold text-[#09120E] hover:bg-[#E2BE4C]"
              >
                <Play className="h-3.5 w-3.5" />
                <span>다음 판 바로 시작</span>
              </button>
            )}
          </div>
        </div>
      )}

      {drawerOpen && (
        <aside className="absolute bottom-14 short:top-11 short:bottom-auto left-3 z-40 flex h-72 short:h-56 w-80 max-w-[calc(100vw-24px)] flex-col rounded-xl border border-[#D4AF37]/30 bg-[#1B0A0D]/96 shadow-2xl">
          <div className="flex items-center justify-between border-b border-white/10 px-3 py-2">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setDrawerTab('chat')}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold ${
                  drawerTab === 'chat' ? 'bg-[#D4AF37]/20 text-[#F5E0A3]' : 'text-[#A3888E]'
                }`}
              >
                채팅
              </button>
              <button
                type="button"
                onClick={() => setDrawerTab('log')}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold ${
                  drawerTab === 'log' ? 'bg-[#D4AF37]/20 text-[#F5E0A3]' : 'text-[#A3888E]'
                }`}
              >
                진행 기록
              </button>
            </div>
            <button type="button" onClick={() => setDrawerOpen(false)} className="text-xs text-[#A3888E] hover:text-white">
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
                  <div key={l.id} className={l.kind === 'win' ? 'text-emerald-300 font-semibold' : 'text-[#E8D8DC]'}>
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
                className="flex-1 rounded-lg border border-white/15 bg-[#120608] px-2.5 py-1.5 text-xs text-white focus:outline-none"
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
