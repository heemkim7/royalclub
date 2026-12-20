import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Bot,
  Dices,
  MessageSquare,
  Minus,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Send,
  Settings,
  Trophy,
  UserPlus,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { countMatchingDiceInPool, isValidLiarsBid } from '../games/liarsDice';
import type { LiarsDicePublicSeat, LiarsDiceSnapshot } from '../games/snapshotTypes';
import type { SeatReaction } from '../poker/types';
import { pokerSound } from '../utils/sound';
import { PotChipPile } from './ChipStack';
import { DiceFace } from './DiceFace';
import { SideRankingsPanel } from './SideRankingsPanel';

interface LiarsDiceTableProps {
  snapshot: LiarsDiceSnapshot;
  reactions: Record<number, SeatReaction>;
  muted: boolean;
  onToggleMuted: () => void;
  onOpenRankings: () => void;
  onOpenSettings: () => void;
  onPlaceBid: (quantity: number, face: number) => void;
  onChallenge: () => void;
  onSpotOn?: () => void;
  onSitDown: (seatIndex: number) => void;
  onAddBot: (seatIndex?: number) => void;
  onRemoveBot: (seatIndex: number) => void;
  onStartGame: () => void;
  onNextHand: () => void;
  onRebuy: () => void;
  onSendChat: (text: string) => void;
  onSendReaction: (text: string) => void;
}

const SIX_PLACEMENTS = [
  'left-1/2 -translate-x-1/2 -bottom-4 sm:-bottom-5 short:bottom-0',
  'left-0 sm:left-3 bottom-[31%] sm:bottom-[20%] short:left-1 short:bottom-[10%]',
  'left-0 sm:left-4 top-[19%] sm:top-[10%] short:left-1 short:top-[6%]',
  'left-1/2 -translate-x-1/2 -top-5 sm:-top-5 short:top-0',
  'right-0 sm:right-4 top-[19%] sm:top-[10%] short:right-1 short:top-[6%]',
  'right-0 sm:right-3 bottom-[31%] sm:bottom-[20%] short:right-1 short:bottom-[10%]',
];

const QUICK_REACTIONS = ['🎲 몇 개일까?', '🤥 거짓말이지!', '🔥 한 개 더!', '😅 들켰나'];

export const LiarsDiceTable: React.FC<LiarsDiceTableProps> = ({
  snapshot,
  reactions,
  muted,
  onToggleMuted,
  onOpenRankings,
  onOpenSettings,
  onPlaceBid,
  onChallenge,
  onSpotOn,
  onSitDown,
  onAddBot,
  onRemoveBot,
  onStartGame,
  onNextHand,
  onRebuy,
  onSendChat,
  onSendReaction,
}) => {
  const [bidQty, setBidQty] = useState(1);
  const [bidFace, setBidFace] = useState<number>(4);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<'chat' | 'log'>('chat');
  const [chatText, setChatText] = useState('');
  const [nowMs, setNowMs] = useState(Date.now());

  const lastSoundSeqRef = useRef(-1);
  const prevTurnActiveRef = useRef(false);

  const isHost = snapshot.hostId === snapshot.youPlayerId;
  const maxSeats = snapshot.maxSeats;
  const anchorSeatIndex = snapshot.youSeatIndex >= 0 ? snapshot.youSeatIndex : 0;
  const heroSeat = snapshot.youSeatIndex >= 0 ? snapshot.seats[snapshot.youSeatIndex] : null;
  const hasEmptySeat = snapshot.seats.some((s) => s === null);
  const playableCount = snapshot.seats.filter((s) => s && s.chips > 0).length;
  const isHeroTurn =
    snapshot.phase === 'BIDDING' &&
    !snapshot.paused &&
    snapshot.youSeatIndex >= 0 &&
    snapshot.currentTurnIndex === snapshot.youSeatIndex;

  const allowSpotOn = Boolean(snapshot.rules?.allowSpotOn);
  const halfRule = Boolean(snapshot.rules?.halfRuleForOnes);

  // Keep default bid controls pointing to a minimal valid bid whenever currentBid updates
  useEffect(() => {
    const cur = snapshot.currentBid;
    const total = Math.max(1, snapshot.totalDiceCount);
    if (!cur) {
      setBidQty(1);
      setBidFace(4);
      return;
    }
    if (cur.face === 1 && halfRule) {
      const doublePlusOne = cur.quantity * 2 + 1;
      if (doublePlusOne <= total) {
        setBidQty(doublePlusOne);
        setBidFace(2);
      } else {
        setBidQty(Math.min(total, cur.quantity + 1));
        setBidFace(1);
      }
    } else if (cur.face < 6) {
      setBidQty(cur.quantity);
      setBidFace(cur.face + 1);
    } else {
      setBidQty(Math.min(total, cur.quantity + 1));
      setBidFace(2);
    }
  }, [snapshot.currentBid, snapshot.roundNumber, snapshot.matchNumber, snapshot.totalDiceCount, halfRule]);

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
    const ev = snapshot.lastSoundEvent;
    if (!ev) return;
    if (ev.seq <= lastSoundSeqRef.current) return;
    lastSoundSeqRef.current = ev.seq;

    if (ev.kind === 'roll') {
      pokerSound.playDiceRoll();
    } else if (ev.kind === 'bid') {
      pokerSound.playChipBet(false);
    } else if (ev.kind === 'liar') {
      pokerSound.playSpecialCallout();
    } else if (ev.kind === 'win') {
      if (snapshot.winnerPlayerId === snapshot.youPlayerId) {
        pokerSound.playWinFanfare();
      } else {
        pokerSound.playChipSweep();
      }
    }
  }, [snapshot.lastSoundEvent, snapshot.winnerPlayerId, snapshot.youPlayerId]);

  useEffect(() => {
    if (isHeroTurn && !prevTurnActiveRef.current) {
      pokerSound.playTurnAlert();
    }
    prevTurnActiveRef.current = isHeroTurn;
  }, [isHeroTurn]);

  const canBidCurrentSelection = useMemo(
    () => isValidLiarsBid(snapshot.currentBid, bidQty, bidFace, snapshot.totalDiceCount, halfRule),
    [snapshot.currentBid, bidQty, bidFace, snapshot.totalDiceCount, halfRule]
  );

  const heroOwnMatchCount = useMemo(() => {
    if (!heroSeat?.dice) return 0;
    const targetFace = snapshot.currentBid ? snapshot.currentBid.face : bidFace;
    return countMatchingDiceInPool(heroSeat.dice, targetFace);
  }, [heroSeat?.dice, snapshot.currentBid, bidFace]);

  const handleSelectFace = (face: number) => {
    pokerSound.unlock();
    const cur = snapshot.currentBid;
    const total = Math.max(1, snapshot.totalDiceCount);
    if (!cur) {
      setBidFace(face);
      return;
    }
    if (halfRule && cur.face !== 1 && face === 1) {
      const halfQty = Math.max(1, Math.ceil(cur.quantity / 2));
      setBidQty(halfQty);
      setBidFace(1);
      return;
    }
    if (halfRule && cur.face === 1 && face !== 1) {
      const doublePlusOne = Math.min(total, cur.quantity * 2 + 1);
      if (isValidLiarsBid(cur, Math.max(bidQty, doublePlusOne), face, total, true)) {
        setBidQty(Math.max(bidQty, doublePlusOne));
        setBidFace(face);
      } else if (cur.quantity + 1 <= total) {
        setBidFace(face);
      }
      return;
    }
    if (isValidLiarsBid(cur, bidQty, face, total, halfRule)) {
      setBidFace(face);
    } else if (face > cur.face && isValidLiarsBid(cur, cur.quantity, face, total, halfRule)) {
      setBidQty(cur.quantity);
      setBidFace(face);
    } else if (cur.quantity + 1 <= total) {
      setBidQty(cur.quantity + 1);
      setBidFace(face);
    }
  };

  const seatHint = snapshot.currentBid
    ? `현재 선언: ${snapshot.currentBid.face === 1 ? '★1' : `${snapshot.currentBid.face}눈`} × ${snapshot.currentBid.quantity}개`
    : heroSeat?.dice
      ? `내 주사위 중 ${bidFace === 1 ? '★1' : `${bidFace}눈`}(조커 포함): ${heroOwnMatchCount}개`
      : null;

  return (
    <div className="relative flex h-[100dvh] w-full flex-col overflow-hidden bg-[#07110D] text-[#F5F2EB]">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(16,66,46,0.34)_0%,rgba(6,14,10,0.97)_78%)]" />

      {/* Top Header */}
      <header className="relative z-30 flex items-center justify-between gap-2 border-b border-white/10 bg-[#0A1611]/95 px-3 py-2 sm:px-5 short:py-1 short:px-2.5">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
          <span className="rounded bg-amber-500/20 border border-amber-400/40 px-2 py-0.5 text-[11px] font-bold text-[#F5E0A3] whitespace-nowrap">
            거짓말 주사위
          </span>
          <span className="font-semibold text-xs sm:text-sm text-white truncate">{snapshot.roomName}</span>
          {allowSpotOn && (
            <span className="hidden sm:inline rounded border border-emerald-400/40 bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold text-emerald-200 whitespace-nowrap">
              스팟온
            </span>
          )}
          {halfRule && (
            <span className="hidden sm:inline rounded border border-sky-400/40 bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-bold text-sky-200 whitespace-nowrap">
              ★1 절반
            </span>
          )}
          <div className="hidden md:flex items-center gap-2 text-xs text-[#9AA8A0] whitespace-nowrap tabular-nums shrink-0">
            <span>매치 #{snapshot.matchNumber} · R{snapshot.roundNumber}</span>
            <span>·</span>
            <span>총 주사위 {snapshot.totalDiceCount}개</span>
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
            className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-[#0F1E18] px-2.5 py-1.5 short:py-1 short:px-2 text-xs font-medium text-[#D8E2DC] hover:bg-white/10 whitespace-nowrap"
          >
            <BookOpen className="h-3.5 w-3.5 text-[#D4AF37]" />
            <span className="hidden sm:inline">규칙</span>
          </button>
          <button
            type="button"
            onClick={onToggleMuted}
            aria-label={muted ? '효과음 켜기' : '효과음 끄기'}
            className="rounded-lg border border-white/15 bg-[#0F1E18] p-1.5 short:p-1 text-[#D8E2DC] hover:bg-white/10"
          >
            {muted ? <VolumeX className="h-4 w-4 text-rose-400" /> : <Volume2 className="h-4 w-4 text-[#D4AF37]" />}
          </button>
          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="테이블 설정"
            className="rounded-lg border border-white/15 bg-[#0F1E18] p-1.5 short:p-1 text-[#D8E2DC] hover:bg-white/10"
          >
            <Settings className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Main Arena + Side Guide */}
      <div className="relative z-10 flex flex-1 min-h-0 overflow-hidden">
        <main className="relative flex flex-1 items-center justify-center px-3 py-8 sm:px-8 lg:px-6 xl:px-10 sm:py-10 short:py-1 short:px-3 min-h-0 min-w-0">
          <div className="relative w-full max-w-[980px] h-full max-h-[500px] sm:max-h-[520px] short:max-h-full">
            {/* Felt Table */}
            <div className="absolute inset-4 sm:inset-6 short:inset-y-2 short:inset-x-6 rounded-[180px] sm:rounded-[260px] bg-gradient-to-b from-[#2A1D12] via-[#1C120B] to-[#110B06] p-3 sm:p-4 short:p-2 shadow-[0_26px_64px_rgba(0,0,0,0.88)] border border-[#D4AF37]/35">
              <div className="relative h-full w-full overflow-hidden rounded-[160px] sm:rounded-[240px] border-2 border-[#D4AF37]/45 bg-[#0E432D]">
                <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(26,112,74,0.6)_0%,rgba(9,43,29,0.95)_85%)]" />
                <div className="pointer-events-none absolute inset-3 sm:inset-5 rounded-[145px] sm:rounded-[220px] border border-[#D4AF37]/25" />

                <div className="relative flex h-full w-full flex-col items-center justify-center px-4 text-center">
                  {snapshot.phase !== 'WAITING' && (
                    <>
                      {/* Pot & Total Dice */}
                      <div className="flex flex-wrap items-center justify-center gap-2 mb-2.5 short:mb-1">
                        <div className="inline-flex items-center gap-2 rounded-lg border border-[#D4AF37]/45 bg-black/75 px-3.5 py-1.5 short:px-2.5 short:py-0.5 shadow">
                          <PotChipPile totalPot={snapshot.pot} />
                          <span className="text-[11px] font-semibold text-[#D4AF37]">상금 풀</span>
                          <span className="font-mono-num text-sm font-bold text-[#FFF6DC]">
                            {snapshot.pot.toLocaleString()}
                          </span>
                        </div>
                        <div className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-black/65 px-3 py-1.5 short:px-2.5 short:py-0.5 text-xs text-[#D4DDD8]">
                          <Dices className="h-3.5 w-3.5 text-[#D4AF37]" />
                          <span>남은 주사위</span>
                          <strong className="font-mono-num text-white">{snapshot.totalDiceCount}개</strong>
                        </div>
                      </div>

                      {/* REVEAL Callout */}
                      {snapshot.phase === 'REVEAL' && snapshot.lastReveal && (
                        <div className="relative z-30 animate-callout-pop max-w-md rounded-xl border-2 border-[#D4AF37]/70 bg-[#0A1812]/95 px-5 py-3 short:px-3.5 short:py-1.5 shadow-2xl">
                          <div className="text-xs font-bold text-amber-300">
                            {snapshot.lastReveal.callType === 'spot_on'
                              ? `${snapshot.lastReveal.challengerName} “딱! (스팟온)” 도전`
                              : `${snapshot.lastReveal.challengerName} “거짓말!” 도전`}
                          </div>
                          <div className="mt-1 flex items-center justify-center gap-2 text-sm sm:text-base font-extrabold text-white">
                            <span>선언 {snapshot.lastReveal.bid.quantity}개</span>
                            <span className="text-[#8D9C94]">vs</span>
                            <span className="text-[#F5E0A3]">실제 {snapshot.lastReveal.actualCount}개</span>
                            <DiceFace value={snapshot.lastReveal.bid.face} size="xs" wildStar />
                          </div>
                          <div className="mt-1 text-xs font-semibold text-rose-300">
                            {snapshot.lastReveal.callType === 'spot_on'
                              ? snapshot.lastReveal.spotOnSuccess
                                ? '정확히 적중! 도전자 제외 전원 주사위 -1'
                                : `빗나갔다! ${snapshot.lastReveal.loserName} 주사위 -1 (남은 ${snapshot.lastReveal.loserRemainingDice}개)`
                              : `${snapshot.lastReveal.wasLiar ? '거짓말 적발!' : '진짜였다! 도전자 실패!'} · ${snapshot.lastReveal.loserName} 주사위 -1 (남은 ${snapshot.lastReveal.loserRemainingDice}개)`}
                          </div>
                        </div>
                      )}

                      {/* GAME OVER Banner */}
                      {snapshot.phase === 'GAME_OVER' && (
                        <div className="relative z-30 animate-callout-pop flex flex-col items-center gap-2 short:gap-1 max-w-md rounded-xl border-2 border-[#D4AF37]/80 bg-[#091812]/95 px-6 py-3.5 short:px-4 short:py-2 shadow-2xl">
                          <div className="inline-flex items-center gap-2 text-base sm:text-lg short:text-sm font-extrabold text-[#F5E0A3]">
                            <Trophy className="h-5 w-5 text-[#D4AF37]" />
                            <span>{snapshot.winnerName} 최종 생존 우승!</span>
                          </div>
                          {snapshot.lastReveal && (
                            <div className="text-xs text-[#C4CEC8]">
                              마지막 판정: 선언 {snapshot.lastReveal.bid.quantity}개 / 실제 {snapshot.lastReveal.actualCount}개
                            </div>
                          )}
                          <div className="text-xs font-mono-num font-bold text-emerald-300">
                            +{snapshot.pot.toLocaleString()} 칩 획득
                          </div>
                          {isHost && (
                            <button
                              type="button"
                              onClick={onNextHand}
                              className="mt-1 inline-flex items-center gap-1.5 rounded-lg bg-[#D4AF37] px-4 py-1.5 short:py-1 text-xs font-bold text-[#09120E] hover:bg-[#E2BE4C]"
                            >
                              <Play className="h-3.5 w-3.5" />
                              <span>다음 매치 바로 시작</span>
                            </button>
                          )}
                        </div>
                      )}

                      {/* Active Current Bid Display */}
                      {snapshot.phase === 'BIDDING' && (
                        <div className="mt-1 flex flex-col items-center">
                          {snapshot.currentBid ? (
                            <div className="animate-pot-pulse flex items-center gap-3 rounded-xl border border-[#D4AF37]/50 bg-[#081510]/90 px-4 py-2.5 short:px-3 short:py-1.5 shadow-xl">
                              <DiceFace value={snapshot.currentBid.face} size="md" wildStar />
                              <div className="text-left">
                                <div className="text-[11px] font-semibold text-[#D4AF37]">
                                  {snapshot.currentBid.playerName}의 현재 선언
                                </div>
                                <div className="text-base sm:text-xl short:text-sm font-extrabold text-white tabular-nums">
                                  {snapshot.currentBid.face === 1 ? '★1 (조커)' : `${snapshot.currentBid.face} 눈금`} ×{' '}
                                  <span className="text-[#F5E0A3]">{snapshot.currentBid.quantity}개 이상</span>
                                </div>
                              </div>
                            </div>
                          ) : (
                            <div className="max-w-[190px] sm:max-w-md rounded-xl border border-white/15 bg-black/60 px-3 py-2 sm:px-4 sm:py-2.5 short:px-3 short:py-1.5 text-xs sm:text-sm short:text-xs text-[#D8E2DC]">
                              새 라운드 시작! 선 플레이어가 첫 주사위 개수를 선언하세요
                            </div>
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
                <div className="pointer-events-auto flex flex-col items-center text-center max-w-[215px] sm:max-w-sm short:max-w-xs rounded-xl border border-[#D4AF37]/40 bg-[#091812]/94 px-3.5 py-3 sm:px-5 sm:py-4 short:px-4 short:py-2.5 shadow-2xl">
                  <div className="text-[11px] sm:text-xs font-medium text-[#D4AF37]">
                    참여 인원 {snapshot.seats.filter(Boolean).length} / {maxSeats}명
                  </div>
                  <h2 className="mt-1 text-sm sm:text-lg short:text-sm font-bold text-white leading-snug">
                    {playableCount < 2 ? '친구를 기다리는 중입니다' : '거짓말 주사위 준비 완료'}
                  </h2>
                  <p className="mt-1 hidden sm:block short:hidden text-xs text-[#9AA8A0]">
                    눈금 1(★)은 모든 숫자의 조커로 계산됩니다
                  </p>
                  <div className="mt-2.5 sm:mt-3.5 short:mt-2 flex flex-wrap items-center justify-center gap-1.5 sm:gap-2">
                    {isHost && hasEmptySeat && (
                      <button
                        type="button"
                        onClick={() => onAddBot()}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-[#12261D] px-2.5 py-1.5 sm:px-3 sm:py-2 text-xs font-semibold text-white hover:bg-[#193528]"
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
                        <span>매치 시작</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Seated Players */}
            {Array.from({ length: maxSeats }).map((_, visualIdx) => {
              const actualIdx = (anchorSeatIndex + visualIdx) % maxSeats;
              const seat = snapshot.seats[actualIdx] ?? null;
              const placement = SIX_PLACEMENTS[visualIdx % SIX_PLACEMENTS.length];
              const isHero = seat?.playerId === snapshot.youPlayerId;
              const portraitScaleClass =
                visualIdx === 0
                  ? ''
                  : visualIdx === 1
                    ? 'origin-bottom-left scale-[0.82] sm:scale-100'
                    : visualIdx === 2
                      ? 'origin-top-left scale-[0.82] sm:scale-100'
                      : visualIdx === 3
                        ? 'origin-top scale-[0.82] sm:scale-100'
                        : visualIdx === 4
                          ? 'origin-top-right scale-[0.82] sm:scale-100'
                          : 'origin-bottom-right scale-[0.82] sm:scale-100';
              const shortScaleClass =
                visualIdx === 0
                  ? 'short:origin-bottom short:scale-[0.82]'
                  : visualIdx === 3
                    ? 'short:origin-top short:scale-[0.78]'
                    : visualIdx <= 2
                      ? 'short:origin-left short:scale-[0.78]'
                      : 'short:origin-right short:scale-[0.78]';
              return (
                <div
                  key={actualIdx}
                  className={`absolute z-20 ${placement} ${portraitScaleClass} ${shortScaleClass}`}
                >
                  <LiarsSeatCard
                    seatIndex={actualIdx}
                    seat={seat}
                    isHero={isHero}
                    isHost={isHost}
                    isWinner={snapshot.phase === 'GAME_OVER' && snapshot.winnerSeatIndex === actualIdx}
                    canSitHere={snapshot.youSeatIndex === -1}
                    turnProgress={turnProgress}
                    reaction={reactions[actualIdx]}
                    onSitDown={onSitDown}
                    onAddBot={onAddBot}
                    onRemoveBot={onRemoveBot}
                  />
                </div>
              );
            })}
          </div>
        </main>

        <SideRankingsPanel gameType="liars_dice" currentHandHint={seatHint} variant="emerald" />
      </div>

      {/* Bottom Action Dock */}
      <footer className="relative z-30 h-[188px] sm:h-[96px] short:h-[64px] shrink-0 overflow-hidden border-t border-white/10 bg-[#0A1611]/96 px-3 py-2.5 sm:px-6 sm:py-3 short:py-1.5 short:px-3">
        <div className="mx-auto flex h-full max-w-6xl flex-col justify-between gap-2 sm:flex-row sm:items-center sm:justify-between short:flex-row short:items-center short:justify-between short:gap-1.5">
          <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar min-w-0 flex-1">
            <button
              type="button"
              onClick={() => setDrawerOpen((v) => !v)}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-white/15 bg-[#10221A] px-3 py-2 short:px-2 short:py-1 text-xs font-semibold text-[#D8E2DC] hover:bg-white/10 whitespace-nowrap"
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
                className={`${idx === 2 ? 'hidden sm:inline-flex' : 'inline-flex'} shrink-0 short:hidden rounded-lg border border-white/10 bg-[#0E1E17] px-2 py-1.5 text-[11px] text-[#D8E2DC] hover:border-[#D4AF37]/40 whitespace-nowrap`}
              >
                {txt}
              </button>
            ))}
          </div>

          {heroSeat && heroSeat.chips <= 0 && snapshot.phase !== 'BIDDING' && (
            <button
              type="button"
              onClick={onRebuy}
              className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg bg-[#10B981] px-4 py-2 short:px-3 short:py-1 text-xs font-bold text-[#052014] hover:bg-[#34D399] whitespace-nowrap"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>리바인 (+{snapshot.startingChips.toLocaleString()})</span>
            </button>
          )}

          {isHeroTurn ? (
            <div className="flex flex-wrap items-center justify-center sm:justify-end gap-1.5 sm:gap-2 short:flex-nowrap short:gap-1 shrink-0">
              {/* Quantity Stepper */}
              <div className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-[#08130E] p-1">
                <button
                  type="button"
                  onClick={() => setBidQty((q) => Math.max(1, q - 1))}
                  aria-label="개수 감소"
                  className="rounded p-1.5 short:p-1 text-[#C4CEC8] hover:bg-white/10 hover:text-white"
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <span className="min-w-[44px] text-center font-mono-num text-sm short:text-xs font-extrabold text-[#F5E0A3] whitespace-nowrap">
                  {bidQty}개
                </span>
                <button
                  type="button"
                  onClick={() => setBidQty((q) => Math.min(Math.max(1, snapshot.totalDiceCount), q + 1))}
                  aria-label="개수 증가"
                  className="rounded p-1.5 short:p-1 text-[#C4CEC8] hover:bg-white/10 hover:text-white"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>

              {/* Face Selector 1..6 */}
              <div className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-[#08130E] p-1">
                {[1, 2, 3, 4, 5, 6].map((f) => {
                  const selected = bidFace === f;
                  return (
                    <button
                      key={f}
                      type="button"
                      onClick={() => handleSelectFace(f)}
                      className={`rounded-md p-0.5 transition-all ${
                        selected
                          ? 'ring-2 ring-[#D4AF37] bg-[#D4AF37]/20 scale-105'
                          : 'opacity-75 hover:opacity-100'
                      }`}
                      aria-label={`눈금 ${f}${f === 1 ? ' (조커)' : ''}`}
                    >
                      <DiceFace value={f} size="xs" wildStar />
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                data-liars-bid="true"
                disabled={!canBidCurrentSelection}
                onClick={() => {
                  pokerSound.unlock();
                  onPlaceBid(bidQty, bidFace);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#D4AF37] px-4 py-2 short:px-3 short:py-1.5 text-xs sm:text-sm short:text-xs font-extrabold text-[#09120E] shadow-lg hover:bg-[#E2BE4C] disabled:opacity-35 whitespace-nowrap"
              >
                <Dices className="h-4 w-4" />
                <span>{bidFace === 1 ? '★1' : `${bidFace}눈`} {bidQty}개 선언</span>
              </button>

              {snapshot.currentBid && (
                <>
                  <button
                    type="button"
                    data-liars-challenge="true"
                    onClick={() => {
                      pokerSound.unlock();
                      onChallenge();
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-rose-400/50 bg-rose-600 px-4 py-2 short:px-3 short:py-1.5 text-xs sm:text-sm short:text-xs font-extrabold text-white shadow-lg hover:bg-rose-500 whitespace-nowrap"
                  >
                    <AlertTriangle className="h-4 w-4" />
                    <span>거짓말!</span>
                  </button>
                  {allowSpotOn && onSpotOn && (
                    <button
                      type="button"
                      data-liars-spot-on="true"
                      onClick={() => {
                        pokerSound.unlock();
                        onSpotOn();
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/55 bg-emerald-700 px-3.5 py-2 short:px-2.5 short:py-1.5 text-xs sm:text-sm short:text-xs font-extrabold text-white shadow-lg hover:bg-emerald-600 whitespace-nowrap"
                    >
                      <span>딱! (스팟온)</span>
                    </button>
                  )}
                </>
              )}
            </div>
          ) : (
            <div className="text-center sm:text-right text-xs text-[#9AA8A0] whitespace-nowrap">
              {snapshot.phase === 'WAITING'
                ? '호스트가 매치를 시작하면 주사위를 굴립니다.'
                : snapshot.phase === 'REVEAL'
                  ? '모든 주사위 공개! 잠시 후 다음 라운드로 넘어갑니다.'
                  : snapshot.phase === 'GAME_OVER'
                    ? '매치 종료! 잠시 후 새 매치가 시작됩니다.'
                    : `${snapshot.seats[snapshot.currentTurnIndex]?.name ?? '상대'}의 선언을 기다리는 중...`}
            </div>
          )}
        </div>
      </footer>

      {/* Chat & Log Drawer */}
      {drawerOpen && (
        <aside className="fixed right-3 bottom-[192px] sm:bottom-[100px] short:bottom-[68px] z-40 flex h-80 short:h-60 w-80 max-w-[92vw] flex-col rounded-xl border border-[#D4AF37]/30 bg-[#0A1611]/96 shadow-2xl">
          <div className="flex items-center justify-between border-b border-white/10 px-3 py-2">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setDrawerTab('chat')}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold ${
                  drawerTab === 'chat' ? 'bg-[#D4AF37] text-[#09120E]' : 'text-[#9AA8A0]'
                }`}
              >
                채팅
              </button>
              <button
                type="button"
                onClick={() => setDrawerTab('log')}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold ${
                  drawerTab === 'log' ? 'bg-[#D4AF37] text-[#09120E]' : 'text-[#9AA8A0]'
                }`}
              >
                진행 기록
              </button>
            </div>
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              className="rounded p-1 text-[#9AA8A0] hover:text-white"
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
                className="flex-1 rounded-lg border border-white/15 bg-[#060E0A] px-2.5 py-1.5 text-xs text-white focus:border-[#D4AF37] focus:outline-none"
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

interface LiarsSeatCardProps {
  seatIndex: number;
  seat: LiarsDicePublicSeat | null;
  isHero: boolean;
  isHost: boolean;
  isWinner: boolean;
  canSitHere: boolean;
  turnProgress: number;
  reaction?: SeatReaction;
  onSitDown: (seatIndex: number) => void;
  onAddBot: (seatIndex?: number) => void;
  onRemoveBot: (seatIndex: number) => void;
}

const LiarsSeatCard: React.FC<LiarsSeatCardProps> = ({
  seatIndex,
  seat,
  isHero,
  isHost,
  isWinner,
  canSitHere,
  turnProgress,
  reaction,
  onSitDown,
  onAddBot,
  onRemoveBot,
}) => {
  if (!seat) {
    return (
      <div className="flex items-center gap-1 rounded-xl border border-dashed border-white/20 bg-[#0A1712]/75 px-2.5 py-1.5 backdrop-blur-sm">
        {canSitHere && (
          <button
            type="button"
            onClick={() => onSitDown(seatIndex)}
            className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#C4CEC8] hover:text-white whitespace-nowrap"
          >
            <UserPlus className="h-3.5 w-3.5 text-[#D4AF37]" />
            <span>앉기</span>
          </button>
        )}
        {isHost && (
          <button
            type="button"
            onClick={() => onAddBot(seatIndex)}
            className="inline-flex items-center gap-1 rounded-md border border-emerald-500/30 bg-emerald-950/50 px-2 py-0.5 text-[10px] font-semibold text-emerald-300 hover:bg-emerald-900/60 whitespace-nowrap"
          >
            <Bot className="h-3 w-3" />
            <span>+ AI</span>
          </button>
        )}
        {!canSitHere && !isHost && <span className="text-[11px] text-white/40 whitespace-nowrap">빈 좌석</span>}
      </div>
    );
  }

  return (
    <div className="relative flex flex-col items-center">
      {reaction && (
        <div className="animate-reaction-bubble pointer-events-none absolute -top-9 left-1/2 -translate-x-1/2 z-30 rounded-lg border border-[#D4AF37]/50 bg-[#0A1611] px-2.5 py-1 text-[11px] font-semibold text-[#F5E0A3] shadow-lg whitespace-nowrap">
          {reaction.text}
        </div>
      )}

      {/* Dice Display above/on seat */}
      {seat.inMatch && !seat.eliminated && (
        <div className={`mb-1 flex items-center gap-1 ${isHero ? 'gap-1.5' : ''}`}>
          {seat.dice
            ? seat.dice.map((d, idx) => (
                <DiceFace key={idx} value={d} size={isHero ? 'sm' : 'xs'} wildStar />
              ))
            : Array.from({ length: seat.diceCount }).map((_, idx) => (
                <div
                  key={idx}
                  className="h-5 w-5 rounded-[4px] border border-[#D4AF37]/45 bg-gradient-to-b from-[#1B3A2C] to-[#0D2118] flex items-center justify-center text-[10px] font-bold text-[#D4AF37] shadow"
                  aria-hidden="true"
                >
                  ?
                </div>
              ))}
        </div>
      )}

      <div
        className={`relative min-w-[132px] sm:min-w-[152px] rounded-xl border px-3 py-1.5 shadow-xl transition-all ${
          isWinner
            ? 'border-[#D4AF37] bg-[#1D2D16]/95 ring-2 ring-[#D4AF37]'
            : seat.isTurn
              ? 'border-[#D4AF37] bg-[#10261D]/95 ring-2 ring-[#D4AF37]/75'
              : seat.eliminated
                ? 'border-white/10 bg-[#0B120F]/70 opacity-55'
                : 'border-white/15 bg-[#091611]/92'
        }`}
      >
        {seat.isTurn && (
          <div className="absolute inset-x-1 top-0 h-[3px] overflow-hidden rounded-t-xl bg-white/10">
            <div
              className="h-full bg-[#D4AF37] transition-all duration-100"
              style={{ width: `${Math.round(turnProgress * 100)}%` }}
            />
          </div>
        )}

        <div className="flex items-center justify-between gap-1.5">
          <div className="flex items-center gap-1 min-w-0">
            {seat.isBot && <Bot className="h-3.5 w-3.5 shrink-0 text-emerald-400" />}
            <span className={`truncate text-[13px] sm:text-sm font-bold ${isHero ? 'text-[#F5E0A3]' : 'text-white'}`}>
              {seat.name}
            </span>
          </div>
          {isHost && seat.isBot && (
            <button
              type="button"
              onClick={() => onRemoveBot(seatIndex)}
              aria-label={`${seat.name} 제거`}
              className="rounded p-0.5 text-[#8D9C94] hover:bg-white/10 hover:text-rose-300"
            >
              <X className="h-3 w-3" />
            </button>
          )}
        </div>

        <div className="mt-0.5 flex items-center justify-between gap-2 tabular-nums">
          <span className="font-mono-num text-[13px] sm:text-sm font-bold text-[#D6E0DA]">{seat.chips.toLocaleString()}</span>
          <span className={`text-xs font-semibold whitespace-nowrap ${seat.eliminated ? 'text-rose-400' : 'text-[#D4AF37]'}`}>
            {seat.eliminated ? '탈락' : `🎲 ${seat.diceCount}`}
          </span>
        </div>

        {seat.lastBidText && !seat.eliminated && (
          <div className="mt-1 rounded bg-white/8 px-1.5 py-0.5 text-center text-[10px] font-bold text-[#F5E0A3] whitespace-nowrap">
            선언: {seat.lastBidText}
          </div>
        )}
      </div>
    </div>
  );
};
