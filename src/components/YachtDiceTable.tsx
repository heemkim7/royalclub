import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Bot,
  Dices,
  MessageSquare,
  Pause,
  Play,
  RefreshCw,
  RotateCw,
  Send,
  Settings,
  Sparkles,
  Trophy,
  UserPlus,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { YachtSnapshot } from '../games/snapshotTypes';
import { YACHT_CATEGORIES } from '../games/yachtDice';
import type { YachtCategoryId } from '../games/yachtDice';
import type { SeatReaction } from '../poker/types';
import { pokerSound } from '../utils/sound';
import { PotChipPile } from './ChipStack';
import { DiceFace } from './DiceFace';
import { SideRankingsPanel } from './SideRankingsPanel';

interface YachtDiceTableProps {
  snapshot: YachtSnapshot;
  reactions: Record<number, SeatReaction>;
  muted: boolean;
  onToggleMuted: () => void;
  onOpenRankings: () => void;
  onOpenSettings: () => void;
  onToggleHold: (dieIndex: number) => void;
  onRoll: () => void;
  onSelectCategory: (category: YachtCategoryId) => void;
  onSitDown: (seatIndex: number) => void;
  onAddBot: (seatIndex?: number) => void;
  onRemoveBot: (seatIndex: number) => void;
  onStartGame: () => void;
  onNextHand: () => void;
  onRebuy: () => void;
  onSendChat: (text: string) => void;
  onSendReaction: (text: string) => void;
}

const QUICK_REACTIONS = ['🎲 야추 가자!', '🔥 풀하우스!', '👏 나이스 점수', '😅 망했네'];

export const YachtDiceTable: React.FC<YachtDiceTableProps> = ({
  snapshot,
  reactions,
  muted,
  onToggleMuted,
  onOpenRankings,
  onOpenSettings,
  onToggleHold,
  onRoll,
  onSelectCategory,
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
  const [nowMs, setNowMs] = useState(Date.now());
  const [rollingAnim, setRollingAnim] = useState(false);

  const lastSoundSeqRef = useRef(-1);
  const prevTurnActiveRef = useRef(false);

  const isHost = snapshot.hostId === snapshot.youPlayerId;
  const heroSeat = snapshot.youSeatIndex >= 0 ? snapshot.seats[snapshot.youSeatIndex] : null;
  const hasEmptySeat = snapshot.seats.some((s) => s === null);
  const playableCount = snapshot.seats.filter((s) => s && s.chips > 0).length;
  const activeSeat = snapshot.currentTurnIndex >= 0 ? snapshot.seats[snapshot.currentTurnIndex] : null;
  const isHeroTurn =
    snapshot.phase === 'PLAYING' &&
    !snapshot.paused &&
    snapshot.youSeatIndex >= 0 &&
    snapshot.currentTurnIndex === snapshot.youSeatIndex;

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
    const ev = snapshot.lastSoundEvent;
    if (!ev) return;
    if (ev.seq <= lastSoundSeqRef.current) return;
    lastSoundSeqRef.current = ev.seq;

    if (ev.kind === 'roll') {
      pokerSound.playDiceRoll();
      setRollingAnim(true);
      const timer = setTimeout(() => setRollingAnim(false), 320);
      return () => clearTimeout(timer);
    } else if (ev.kind === 'hold') {
      pokerSound.playDiceHold(true);
    } else if (ev.kind === 'score') {
      pokerSound.playScoreChime(false);
    } else if (ev.kind === 'yacht') {
      pokerSound.playScoreChime(true);
    } else if (ev.kind === 'win') {
      if (snapshot.winnerIds.includes(snapshot.youPlayerId)) {
        pokerSound.playWinFanfare();
      } else {
        pokerSound.playChipSweep();
      }
    }
  }, [snapshot.lastSoundEvent, snapshot.winnerIds, snapshot.youPlayerId]);

  useEffect(() => {
    if (isHeroTurn && !prevTurnActiveRef.current) {
      pokerSound.playTurnAlert();
    }
    prevTurnActiveRef.current = isHeroTurn;
  }, [isHeroTurn]);

  const bestOpenHint = useMemo(() => {
    if (!heroSeat || snapshot.phase !== 'PLAYING') return null;
    let bestName: string | null = null;
    let bestPts = -1;
    for (const cat of YACHT_CATEGORIES) {
      if (typeof heroSeat.scores[cat.id] === 'number') continue;
      const pts = snapshot.previewScores[cat.id] ?? 0;
      if (pts > bestPts) {
        bestPts = pts;
        bestName = `${cat.labelKo} (${pts}점)`;
      }
    }
    return bestName;
  }, [heroSeat, snapshot.phase, snapshot.previewScores]);

  const upperCats = YACHT_CATEGORIES.filter((c) => c.section === 'upper');
  const lowerCats = YACHT_CATEGORIES.filter((c) => c.section === 'lower');

  const renderCategoryRow = (cat: (typeof YACHT_CATEGORIES)[number]) => {
    const recorded = heroSeat?.scores[cat.id];
    const isFilled = typeof recorded === 'number';
    const preview = snapshot.previewScores[cat.id] ?? 0;
    const canScore = isHeroTurn && heroSeat && !isFilled;
    const isHot = canScore && ((cat.id === 'yacht' && preview === 50) || (cat.id === 'large_straight' && preview === 30) || preview >= 20);

    return (
      <button
        key={cat.id}
        type="button"
        data-yacht-cat={cat.id}
        disabled={!canScore}
        onClick={() => {
          if (!canScore) return;
          pokerSound.unlock();
          onSelectCategory(cat.id);
        }}
        className={`flex w-full items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 short:py-1 text-left transition-all ${
          isFilled
            ? 'border-white/10 bg-[#07151B]/80 text-[#9FB2B9]'
            : canScore
              ? isHot
                ? 'border-[#D4AF37] bg-[#1D2F1C]/90 hover:bg-[#274024] cursor-pointer shadow-[0_0_12px_rgba(212,175,55,0.2)]'
                : 'border-sky-400/35 bg-[#0D2430]/90 hover:border-[#D4AF37] hover:bg-[#133242] cursor-pointer'
              : 'border-white/8 bg-[#081920]/60 opacity-75'
        }`}
      >
        <div className="min-w-0">
          <div className="text-xs short:text-[11px] font-bold text-white truncate">{cat.labelKo}</div>
          <div className="text-[10px] text-[#839BA3] truncate short:hidden">{cat.hintKo}</div>
        </div>
        <div className="shrink-0 font-mono-num text-xs sm:text-sm short:text-xs font-extrabold tabular-nums">
          {isFilled ? (
            <span className="text-emerald-300">{recorded}</span>
          ) : canScore ? (
            <span className={preview > 0 ? 'text-[#F5E0A3]' : 'text-[#6A8189]'}>
              +{preview}
            </span>
          ) : (
            <span className="text-white/25">-</span>
          )}
        </div>
      </button>
    );
  };

  return (
    <div className="relative flex h-[100dvh] w-full flex-col overflow-hidden bg-[#061014] text-[#F5F2EB]">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(14,72,96,0.32)_0%,rgba(6,16,20,0.97)_78%)]" />

      {/* Header */}
      <header className="relative z-30 flex items-center justify-between gap-2 border-b border-white/10 bg-[#08161C]/95 px-3 py-2 sm:px-5 short:py-1 short:px-2.5">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
          <span className="rounded bg-sky-500/20 border border-sky-400/40 px-2 py-0.5 text-[11px] font-bold text-sky-200 whitespace-nowrap">
            야추 다이스
          </span>
          <span className="font-semibold text-xs sm:text-sm text-[#F5E0A3] truncate">{snapshot.roomName}</span>
          <div className="hidden md:flex items-center gap-2 text-xs text-[#9AB0B8] whitespace-nowrap tabular-nums shrink-0">
            <span>매치 #{snapshot.matchNumber} · 라운드 {snapshot.roundNumber}/12</span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {isHost && hasEmptySeat && (
            <button
              type="button"
              onClick={() => onAddBot()}
              className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/35 bg-[#0F2622] px-2.5 py-1.5 short:py-1 short:px-2 text-xs font-semibold text-emerald-200 hover:bg-[#173630] whitespace-nowrap"
            >
              <Bot className="h-3.5 w-3.5 text-emerald-400" />
              <span className="hidden sm:inline">+ AI</span>
            </button>
          )}
          <button
            type="button"
            onClick={onOpenRankings}
            className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-[#0C1D24] px-2.5 py-1.5 short:py-1 short:px-2 text-xs font-medium text-[#D8E5EA] hover:bg-white/10 whitespace-nowrap"
          >
            <BookOpen className="h-3.5 w-3.5 text-[#D4AF37]" />
            <span className="hidden sm:inline">족보</span>
          </button>
          <button
            type="button"
            onClick={onToggleMuted}
            aria-label={muted ? '효과음 켜기' : '효과음 끄기'}
            className="rounded-lg border border-white/15 bg-[#0C1D24] p-1.5 short:p-1 text-[#D8E5EA] hover:bg-white/10"
          >
            {muted ? <VolumeX className="h-4 w-4 text-rose-400" /> : <Volume2 className="h-4 w-4 text-[#D4AF37]" />}
          </button>
          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="테이블 설정"
            className="rounded-lg border border-white/15 bg-[#0C1D24] p-1.5 short:p-1 text-[#D8E5EA] hover:bg-white/10"
          >
            <Settings className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Main Content + Side Guide */}
      <div className="relative z-10 flex flex-1 min-h-0 overflow-hidden">
        <main className="flex flex-1 flex-col gap-2.5 short:gap-1.5 p-2.5 sm:p-4 short:p-2 min-h-0 min-w-0 overflow-y-auto">
          {/* Top Players Score Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 short:grid-cols-5 gap-2 short:gap-1.5 shrink-0">
            {snapshot.seats.map((seat, idx) => {
              if (!seat) {
                return (
                  <div
                    key={idx}
                    className="flex items-center justify-center gap-1.5 rounded-xl border border-dashed border-white/15 bg-[#08171E]/70 px-2 py-2 short:py-1"
                  >
                    {snapshot.youSeatIndex === -1 && (
                      <button
                        type="button"
                        onClick={() => onSitDown(idx)}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#D8E5EA] hover:text-white whitespace-nowrap"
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
              const reaction = reactions[idx];
              return (
                <div
                  key={idx}
                  className={`relative rounded-xl border px-2.5 py-2 short:px-2 short:py-1 transition-all ${
                    seat.isWinner
                      ? 'border-[#D4AF37] bg-[#1E2E17]/90 ring-2 ring-[#D4AF37]'
                      : seat.isTurn
                        ? 'border-sky-400 bg-[#0E2B38]/95 ring-2 ring-sky-400/70'
                        : 'border-white/12 bg-[#091A22]/90'
                  }`}
                >
                  {reaction && (
                    <div className="animate-reaction-bubble pointer-events-none absolute -bottom-7 left-1/2 -translate-x-1/2 z-30 rounded-lg border border-[#D4AF37]/50 bg-[#08161C] px-2 py-0.5 text-[10px] font-semibold text-[#F5E0A3] shadow-lg whitespace-nowrap">
                      {reaction.text}
                    </div>
                  )}
                  {seat.isTurn && (
                    <div className="absolute inset-x-1 top-0 h-[2.5px] overflow-hidden rounded-t-xl bg-white/10">
                      <div className="h-full bg-sky-400" style={{ width: `${Math.round(turnProgress * 100)}%` }} />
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
                        className="rounded p-0.5 text-[#839BA3] hover:text-rose-300"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                  <div className="mt-1 short:mt-0.5 flex items-baseline justify-between gap-2 tabular-nums">
                    <span className="font-mono-num text-sm sm:text-base short:text-xs font-extrabold text-[#F5E0A3]">
                      {seat.totals.totalScore}점
                    </span>
                    <span className="text-[11px] sm:text-xs font-semibold text-[#B3C8CF]">
                      {seat.totals.filledCount}/12 · {seat.chips.toLocaleString()}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Center Body */}
          {snapshot.phase === 'WAITING' ? (
            <div className="flex flex-1 items-center justify-center">
              <div className="max-w-sm rounded-2xl border border-[#D4AF37]/35 bg-[#091A22]/95 px-6 py-5 text-center shadow-2xl">
                <Dices className="mx-auto h-9 w-9 text-[#D4AF37]" />
                <h2 className="mt-2 text-lg font-bold text-white">
                  {playableCount < 2 ? '친구를 기다리는 중입니다' : '야추 다이스 준비 완료'}
                </h2>
                <p className="mt-1 text-xs text-[#9AB0B8]">
                  주사위 5개를 최대 3번 굴려 12가지 족보를 채우는 최고 점수 승부!
                </p>
                <div className="mt-4 flex items-center justify-center gap-2">
                  {isHost && hasEmptySeat && (
                    <button
                      type="button"
                      onClick={() => onAddBot()}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-[#102833] px-3 py-2 text-xs font-semibold text-white"
                    >
                      <Bot className="h-3.5 w-3.5 text-[#D4AF37]" />
                      <span>AI 추가</span>
                    </button>
                  )}
                  {isHost && playableCount >= 2 && (
                    <button
                      type="button"
                      onClick={onStartGame}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#D4AF37] px-4 py-2 text-xs font-bold text-[#09120E] hover:bg-[#E2BE4C]"
                    >
                      <Play className="h-3.5 w-3.5" />
                      <span>게임 시작</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="grid flex-1 min-h-0 grid-cols-1 lg:grid-cols-12 short:grid-cols-12 gap-3 short:gap-2">
              {/* Left: Dice Tray & Roll Controls */}
              <section className="lg:col-span-5 short:col-span-5 flex flex-col items-center justify-between rounded-2xl border border-[#D4AF37]/30 bg-gradient-to-b from-[#0C2630]/90 to-[#07161D]/95 p-4 short:p-2.5 shadow-xl">
                <div className="flex w-full items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-2 rounded-lg border border-[#D4AF37]/40 bg-black/50 px-2.5 py-1 text-xs">
                    <PotChipPile totalPot={snapshot.pot} />
                    <span className="font-mono-num font-bold text-[#F5E0A3]">{snapshot.pot.toLocaleString()}</span>
                  </div>
                  <div className="text-xs font-semibold text-sky-200 whitespace-nowrap">
                    {snapshot.phase === 'GAME_OVER'
                      ? '매치 종료'
                      : `${activeSeat?.name ?? ''} 턴 · ${snapshot.rollsUsed}/3회`}
                  </div>
                </div>

                {/* Winner Banner or 5 Dice */}
                {snapshot.phase === 'GAME_OVER' ? (
                  <div className="animate-callout-pop my-3 flex flex-col items-center text-center gap-2 rounded-xl border border-[#D4AF37]/60 bg-[#0A1E26]/95 px-4 py-3.5 shadow-xl">
                    <div className="inline-flex items-center gap-1.5 text-base font-extrabold text-[#F5E0A3]">
                      <Trophy className="h-5 w-5 text-[#D4AF37]" />
                      <span>{snapshot.winnerNames.join(', ')} 우승!</span>
                    </div>
                    <div className="text-xs text-emerald-300 font-mono-num font-bold">
                      상금 {snapshot.pot.toLocaleString()} 칩 획득
                    </div>
                    {isHost && (
                      <button
                        type="button"
                        onClick={onNextHand}
                        className="mt-1 inline-flex items-center gap-1.5 rounded-lg bg-[#D4AF37] px-4 py-1.5 text-xs font-bold text-[#09120E] hover:bg-[#E2BE4C]"
                      >
                        <Play className="h-3.5 w-3.5" />
                        <span>다음 매치 바로 시작</span>
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="my-3 short:my-1.5 flex flex-col items-center gap-3 short:gap-1.5">
                    <div className={`flex items-center justify-center gap-2 sm:gap-3 short:gap-1.5 ${rollingAnim ? 'animate-pot-pulse' : ''}`}>
                      {snapshot.dice.map((val, idx) => (
                        <DiceFace
                          key={idx}
                          value={val}
                          size="lg"
                          locked={Boolean(snapshot.held[idx])}
                          clickable={isHeroTurn && snapshot.rollsLeft > 0}
                          onClick={() => {
                            if (!isHeroTurn || snapshot.rollsLeft <= 0) return;
                            pokerSound.unlock();
                            onToggleHold(idx);
                          }}
                        />
                      ))}
                    </div>
                    <div className="text-[11px] text-[#9AB0B8] text-center">
                      {isHeroTurn
                        ? snapshot.rollsLeft > 0
                          ? '주사위를 클릭해 고정(HOLD) 후 다시 굴리거나 오른쪽 족보를 선택하세요'
                          : '굴림 완료! 오른쪽 점수판에서 기록할 족보를 선택하세요'
                        : `${activeSeat?.name ?? '상대'}의 주사위 턴 진행 중...`}
                    </div>
                  </div>
                )}

                <div className="flex w-full items-center justify-center gap-2">
                  {isHeroTurn && snapshot.rollsLeft > 0 && (
                    <button
                      type="button"
                      data-yacht-roll="true"
                      onClick={() => {
                        pokerSound.unlock();
                        onRoll();
                      }}
                      className="inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-[#D4AF37] px-5 py-2.5 short:py-1.5 text-xs sm:text-sm short:text-xs font-extrabold text-[#09120E] shadow-lg hover:bg-[#E2BE4C] active:scale-95 transition-all whitespace-nowrap"
                    >
                      <RotateCw className="h-4 w-4" />
                      <span>다시 굴리기 (남은 {snapshot.rollsLeft}회)</span>
                    </button>
                  )}
                  {snapshot.paused && (
                    <div className="inline-flex items-center gap-1 rounded-lg border border-amber-400/50 bg-black/80 px-3 py-1 text-xs font-bold text-amber-300">
                      <Pause className="h-3.5 w-3.5" />
                      <span>일시정지됨</span>
                    </div>
                  )}
                </div>
              </section>

              {/* Right: Interactive 12-Category Scorecard */}
              <section className="lg:col-span-7 short:col-span-7 flex flex-col rounded-2xl border border-white/12 bg-[#08171E]/92 p-3 short:p-2 shadow-xl min-h-0 overflow-y-auto">
                <div className="mb-2 short:mb-1 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-[#F5E0A3]">
                    <Sparkles className="h-3.5 w-3.5 text-[#D4AF37]" />
                    <span>내 점수판 {isHeroTurn ? '(빈 칸 클릭 시 즉시 기록)' : ''}</span>
                  </div>
                  {heroSeat && (
                    <div className="text-[11px] font-mono-num text-[#9AB0B8] whitespace-nowrap">
                      상단 {heroSeat.totals.upperSum}/63
                      {heroSeat.totals.upperBonus > 0 ? (
                        <span className="ml-1 text-emerald-300 font-bold">(+35 보너스!)</span>
                      ) : (
                        <span className="ml-1 text-[#6A8189]">(+35 도전)</span>
                      )}
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 short:grid-cols-2 gap-2 short:gap-1">
                  <div className="space-y-1.5 short:space-y-1">
                    {upperCats.map(renderCategoryRow)}
                  </div>
                  <div className="space-y-1.5 short:space-y-1">
                    {lowerCats.map(renderCategoryRow)}
                  </div>
                </div>
              </section>
            </div>
          )}
        </main>

        <SideRankingsPanel gameType="yacht_dice" currentHandHint={bestOpenHint} variant="emerald" />
      </div>

      {/* Footer */}
      <footer className="relative z-30 border-t border-white/10 bg-[#08161C]/96 px-3 py-2 sm:px-6 short:py-1 short:px-3">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar min-w-0 flex-1">
            <button
              type="button"
              onClick={() => setDrawerOpen((v) => !v)}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-white/15 bg-[#0E242D] px-3 py-1.5 short:py-1 text-xs font-semibold text-[#D8E5EA] hover:bg-white/10 whitespace-nowrap"
            >
              <MessageSquare className="h-3.5 w-3.5" />
              <span>채팅 · 기록</span>
            </button>
            {QUICK_REACTIONS.slice(0, 3).map((txt, idx) => (
              <button
                key={txt}
                type="button"
                onClick={() => onSendReaction(txt)}
                className={`${idx >= 1 ? 'hidden sm:inline-flex' : 'inline-flex'} shrink-0 short:hidden rounded-lg border border-white/10 bg-[#0B1D24] px-2 py-1.5 text-[11px] text-[#D8E5EA] hover:border-[#D4AF37]/40 whitespace-nowrap`}
              >
                {txt}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {heroSeat && heroSeat.chips <= 0 && snapshot.phase !== 'PLAYING' && (
              <button
                type="button"
                onClick={onRebuy}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#10B981] px-3.5 py-1.5 text-xs font-bold text-[#052014] hover:bg-[#34D399] whitespace-nowrap"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>리바인 (+{snapshot.startingChips.toLocaleString()})</span>
              </button>
            )}
            {heroSeat && (
              <div className="text-xs font-mono-num font-bold text-[#F5E0A3] whitespace-nowrap">
                내 총점 <span className="text-white">{heroSeat.totals.totalScore}점</span>
              </div>
            )}
          </div>
        </div>
      </footer>

      {drawerOpen && (
        <aside className="fixed right-3 bottom-16 short:bottom-12 z-40 flex h-72 short:h-56 w-80 max-w-[92vw] flex-col rounded-xl border border-[#D4AF37]/30 bg-[#08161C]/96 shadow-2xl">
          <div className="flex items-center justify-between border-b border-white/10 px-3 py-2">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setDrawerTab('chat')}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold ${
                  drawerTab === 'chat' ? 'bg-[#D4AF37] text-[#09120E]' : 'text-[#9AB0B8]'
                }`}
              >
                채팅
              </button>
              <button
                type="button"
                onClick={() => setDrawerTab('log')}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold ${
                  drawerTab === 'log' ? 'bg-[#D4AF37] text-[#09120E]' : 'text-[#9AB0B8]'
                }`}
              >
                진행 기록
              </button>
            </div>
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              className="rounded p-1 text-[#9AB0B8] hover:text-white"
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
                          : 'text-[#B8C4BE]'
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
                className="flex-1 rounded-lg border border-white/15 bg-[#051015] px-2.5 py-1.5 text-xs text-white focus:border-[#D4AF37] focus:outline-none"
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
