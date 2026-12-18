import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Bot,
  Building2,
  Compass,
  Dice5,
  KeyRound,
  MessageSquare,
  Pause,
  Play,
  RefreshCw,
  Rocket,
  RotateCcw,
  Send,
  Settings,
  Trophy,
  UserPlus,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { MarbleColorGroup, MarbleTileState } from '../games/bluemarble';
import type { MarbleSnapshot } from '../games/snapshotTypes';
import type { SeatReaction } from '../poker/types';
import { pokerSound } from '../utils/sound';
import { SideRankingsPanel } from './SideRankingsPanel';
import { ImpactBurst } from './TactileEffects';

interface BlueMarbleTableProps {
  snapshot: MarbleSnapshot;
  reactions: Record<number, SeatReaction>;
  muted: boolean;
  onToggleMuted: () => void;
  onOpenRankings: () => void;
  onOpenSettings: () => void;
  onRollDice: (payBail?: boolean) => void;
  onBuyOrBuild: (targetLevel: number) => void;
  onAckGoldenKey: () => void;
  onWorldTravel: (targetTileIndex: number) => void;
  onSitDown: (seatIndex: number) => void;
  onAddBot: (seatIndex?: number) => void;
  onRemoveBot: (seatIndex: number) => void;
  onStartGame: () => void;
  onNextHand: () => void;
  onRebuy: () => void;
  onSendChat: (text: string) => void;
  onSendReaction: (text: string) => void;
}

const QUICK_REACTIONS = ['🎲 더블 가자!', '🏙️ 서울 독식!', '🗝️ 황금열쇠 대박', '🏝️ 무인도 탈출'];

const PLAYER_COLORS = [
  { bg: 'bg-rose-500', border: 'border-rose-400', ring: 'ring-rose-400/70', text: 'text-rose-200', dot: '#F43F5E' },
  { bg: 'bg-sky-500', border: 'border-sky-400', ring: 'ring-sky-400/70', text: 'text-sky-200', dot: '#38BDF8' },
  { bg: 'bg-emerald-500', border: 'border-emerald-400', ring: 'ring-emerald-400/70', text: 'text-emerald-200', dot: '#10B981' },
  { bg: 'bg-amber-400', border: 'border-amber-300', ring: 'ring-amber-300/70', text: 'text-amber-200', dot: '#FBBF24' },
];

const GROUP_BAR_COLOR: Record<MarbleColorGroup, string> = {
  special: 'bg-[#D4AF37]',
  asia: 'bg-amber-400',
  resort: 'bg-teal-400',
  africa_med: 'bg-orange-400',
  north_eu: 'bg-sky-400',
  west_eu: 'bg-indigo-400',
  americas: 'bg-rose-500',
  capital: 'bg-fuchsia-400',
};

function getGridCoordsForTile(index: number): { row: number; col: number } {
  if (index <= 6) return { row: 7, col: 7 - index };
  if (index <= 12) return { row: 7 - (index - 6), col: 1 };
  if (index <= 18) return { row: 1, col: 1 + (index - 12) };
  return { row: 1 + (index - 18), col: 7 };
}

const MiniDiceFace: React.FC<{ value: number; rollingKey: number }> = ({ value, rollingKey }) => {
  const pips: Record<number, [number, number][]> = {
    1: [[50, 50]],
    2: [[28, 28], [72, 72]],
    3: [[28, 28], [50, 50], [72, 72]],
    4: [[28, 28], [72, 28], [28, 72], [72, 72]],
    5: [[28, 28], [72, 28], [50, 50], [28, 72], [72, 72]],
    6: [[28, 25], [72, 25], [28, 50], [72, 50], [28, 75], [72, 75]],
  };
  return (
    <svg
      key={rollingKey}
      viewBox="0 0 100 100"
      className="animate-dice-tumble h-9 w-9 sm:h-11 sm:w-11 rounded-xl border border-[#D4AF37]/70 bg-gradient-to-b from-[#FFFDF7] to-[#EDE5D2] shadow-lg"
      aria-label={`주사위 ${value}`}
    >
      {(pips[value] ?? pips[1]).map(([cx, cy], idx) => (
        <circle key={idx} cx={cx} cy={cy} r={value === 1 ? 14 : 9.5} fill={value === 1 ? '#C81E2B' : '#181B20'} />
      ))}
    </svg>
  );
};

export const BlueMarbleTable: React.FC<BlueMarbleTableProps> = ({
  snapshot,
  reactions,
  muted,
  onToggleMuted,
  onOpenRankings,
  onOpenSettings,
  onRollDice,
  onBuyOrBuild,
  onAckGoldenKey,
  onWorldTravel,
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
  const [diceAnimKey, setDiceAnimKey] = useState(0);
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

    if (ev.kind === 'dice' || ev.kind === 'double') {
      setDiceAnimKey((k) => k + 1);
      pokerSound.playDiceRoll();
      pokerSound.playMarbleStepHop(snapshot.dice[0] + snapshot.dice[1]);
      if (ev.kind === 'double') {
        setBurstCue({ key: ev.seq, label: `더블 (${snapshot.dice[0]}+${snapshot.dice[1]})!`, tone: 'gold', heavy: true });
      }
    } else if (ev.kind === 'buy' || ev.kind === 'build') {
      pokerSound.playMarbleBuild(ev.kind === 'build' ? 3 : 1);
      setBurstCue({ key: ev.seq, label: ev.kind === 'build' ? '랜드마크 건설!' : '도시 인수!', tone: 'emerald' });
    } else if (ev.kind === 'toll') {
      pokerSound.playChipBet(true);
      setBurstCue({ key: ev.seq, label: '통행료 정산!', tone: 'crimson' });
    } else if (ev.kind === 'key') {
      pokerSound.playMarbleGoldenKey();
      setBurstCue({ key: ev.seq, label: '황금열쇠 오픈! 🗝️', tone: 'gold', heavy: true });
    } else if (ev.kind === 'jail') {
      pokerSound.playLiarSiren();
      setBurstCue({ key: ev.seq, label: '무인도 표류 🏝️', tone: 'orange', heavy: true });
    } else if (ev.kind === 'space') {
      pokerSound.playScoreChime(true);
      setBurstCue({ key: ev.seq, label: '우주여행 워프 🚀', tone: 'gold', heavy: true });
    } else if (ev.kind === 'win') {
      pokerSound.playWinFanfare();
      setBurstCue({ key: ev.seq, label: `🏆 ${snapshot.winnerName ?? ''} 우승!`, tone: 'gold', heavy: true });
    }
  }, [snapshot.lastSoundEvent, snapshot.dice, snapshot.winnerName]);

  const isHost = snapshot.hostId === snapshot.youPlayerId;
  const mySeat = snapshot.youSeatIndex >= 0 ? snapshot.seats[snapshot.youSeatIndex] : null;
  const currentSeat = snapshot.currentTurnIndex >= 0 ? snapshot.seats[snapshot.currentTurnIndex] : null;
  const activeSeatsCount = useMemo(() => snapshot.seats.filter(Boolean).length, [snapshot.seats]);

  const isMyTurn =
    snapshot.youSeatIndex >= 0 &&
    snapshot.currentTurnIndex === snapshot.youSeatIndex &&
    snapshot.phase !== 'WAITING' &&
    snapshot.phase !== 'GAME_OVER';

  const landedTile: MarbleTileState | null =
    currentSeat ? snapshot.board[currentSeat.position] ?? null : null;

  const myBuildOptions = useMemo(() => {
    if (!isMyTurn || snapshot.phase !== 'BUY_OR_BUILD' || !mySeat || !landedTile) return [];
    const options: { level: number; label: string; cost: number }[] = [];
    if (landedTile.ownerSeatIndex === null) {
      const landCost = landedTile.landCostMult * snapshot.ante;
      options.push({ level: 1, label: '땅 매입', cost: landCost });
      if (landedTile.kind === 'CITY') {
        options.push({ level: 2, label: '+ 별장', cost: landCost + landedTile.buildCostMult * snapshot.ante });
        options.push({ level: 3, label: '+ 빌딩', cost: landCost + landedTile.buildCostMult * snapshot.ante * 2 });
      }
    } else if (landedTile.ownerSeatIndex === mySeat.seatIndex && landedTile.kind === 'CITY') {
      const next = landedTile.level + 1;
      if (next <= 4) {
        const names = ['', '땅', '별장', '빌딩', '호텔(랜드마크)'];
        options.push({
          level: next,
          label: `${names[next]} 증축`,
          cost: landedTile.buildCostMult * snapshot.ante,
        });
      }
    }
    return options;
  }, [isMyTurn, snapshot.phase, snapshot.ante, mySeat, landedTile]);

  const mySummaryHint = useMemo(() => {
    if (!mySeat) return null;
    const ownedCount = snapshot.board.filter((t) => t.ownerSeatIndex === mySeat.seatIndex).length;
    return `보유 도시 ${ownedCount}개 · 총자산 ${mySeat.netWorth.toLocaleString()}`;
  }, [mySeat, snapshot.board]);

  const handleChatSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = chatText.trim();
    if (!clean) return;
    onSendChat(clean);
    setChatText('');
  };

  return (
    <div className="relative flex h-[100dvh] w-full overflow-hidden bg-[#060E0B] text-[#F5F2EB] select-none">
      <div className="relative flex flex-1 min-w-0 flex-col justify-between overflow-hidden">
        {/* Top Header */}
        <header className="relative z-20 flex items-center justify-between gap-2 border-b border-[#D4AF37]/25 bg-[#081510]/90 px-3 py-2 sm:px-5 backdrop-blur-md">
          <div className="flex items-center gap-2 min-w-0">
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4AF37]/45 bg-[#122920] px-2.5 py-1 text-xs font-extrabold text-[#F5E0A3] whitespace-nowrap">
              <Compass className="h-3.5 w-3.5" />
              <span>부루마블</span>
            </span>
            <div className="min-w-0">
              <div className="truncate text-xs sm:text-sm font-bold text-white">{snapshot.roomName}</div>
              <div className="text-[10px] sm:text-[11px] text-[#9AA8A0] tabular-nums truncate">
                방 #{snapshot.roomId} · 턴 {snapshot.roundNumber}/{snapshot.maxRounds} · 기본단위 {snapshot.ante.toLocaleString()}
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
                <span>{snapshot.phase === 'WAITING' ? '게임 시작' : '새 매치 시작'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setDrawerOpen((v) => !v)}
              aria-label="채팅 및 로그"
              className="rounded-lg border border-white/15 bg-[#0C1F17] p-2 text-[#D4DDD8]"
            >
              <MessageSquare className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onOpenRankings}
              aria-label="부루마블 규칙 보기"
              className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-[#0C1F17] px-2.5 py-2 text-xs font-semibold text-[#F5E0A3]"
            >
              <BookOpen className="h-4 w-4" />
              <span className="hidden sm:inline">규칙</span>
            </button>
            <button
              type="button"
              onClick={onToggleMuted}
              aria-label={muted ? '소리 켜기' : '음소거'}
              className="rounded-lg border border-white/15 bg-[#0C1F17] p-2 text-[#D4DDD8]"
            >
              {muted ? <VolumeX className="h-4 w-4 text-rose-400" /> : <Volume2 className="h-4 w-4 text-[#D4AF37]" />}
            </button>
            <button
              type="button"
              onClick={onOpenSettings}
              aria-label="테이블 설정"
              className="rounded-lg border border-white/15 bg-[#0C1F17] p-2 text-[#D4DDD8]"
            >
              <Settings className="h-4 w-4" />
            </button>
          </div>
        </header>

        {/* Main Scrollable Board & Players Area */}
        <main className="relative z-10 flex flex-1 flex-col items-center justify-start overflow-y-auto overflow-x-hidden px-2 py-2 sm:px-4 sm:py-3">
          {/* Player Asset Cards */}
          <section
            aria-label="플레이어 자산 현황"
            className="mb-2 grid w-full max-w-4xl grid-cols-2 gap-1.5 sm:grid-cols-4"
          >
            {snapshot.seats.map((seat, idx) => {
              const pColor = PLAYER_COLORS[idx % PLAYER_COLORS.length];
              if (!seat) {
                return (
                  <div
                    key={`mb-empty-${idx}`}
                    className="flex flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-white/15 bg-[#081510]/65 p-2"
                  >
                    <span className="text-[10px] text-[#8D9C94]">빈 자리 #{idx + 1}</span>
                    <div className="flex gap-1">
                      {snapshot.youSeatIndex < 0 && (
                        <button
                          type="button"
                          onClick={() => onSitDown(idx)}
                          className="rounded bg-[#D4AF37] px-2 py-0.5 text-[10px] font-bold text-[#09120E]"
                        >
                          앉기
                        </button>
                      )}
                      {isHost && (
                        <button
                          type="button"
                          onClick={() => onAddBot(idx)}
                          className="rounded border border-white/15 bg-white/5 px-2 py-0.5 text-[10px] text-white"
                        >
                          +AI
                        </button>
                      )}
                    </div>
                  </div>
                );
              }

              const isMe = idx === snapshot.youSeatIndex;
              return (
                <div
                  key={seat.playerId}
                  className={`relative rounded-xl border p-2 transition-all ${
                    seat.isTurn
                      ? `${pColor.border} bg-[#112A1F] ring-2 ${pColor.ring} shadow-lg`
                      : 'border-white/12 bg-[#0A1913]/90'
                  }`}
                >
                  {reactions[idx] && (
                    <div className="pointer-events-none absolute -top-2.5 right-1 z-30 rounded-full border border-[#D4AF37]/60 bg-[#1B1206] px-2 py-0.5 text-[10px] font-bold text-[#FFF4D2]">
                      {reactions[idx].text}
                    </div>
                  )}
                  <div className="flex items-center justify-between gap-1">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className={`h-2.5 w-2.5 rounded-full shrink-0 ${pColor.bg}`} />
                      <span className="truncate text-xs font-bold text-white">
                        {seat.name}
                        {isMe ? '(나)' : ''}
                      </span>
                    </div>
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
                    <span className="font-mono-num font-bold text-[#F5E0A3]">{seat.chips.toLocaleString()}</span>
                    <span className="text-[10px] text-[#9AA8A0]">
                      총 {seat.netWorth.toLocaleString()}
                    </span>
                  </div>
                  <div className="mt-0.5 flex items-center justify-between text-[10px] text-[#BCC7C1]">
                    <span className="truncate">{seat.lastActionText ?? '대기'}</span>
                    {seat.islandTurnsLeft > 0 && (
                      <span className="rounded bg-amber-500/25 px-1 font-bold text-amber-200">
                        🏝️{seat.islandTurnsLeft}
                      </span>
                    )}
                    {seat.bankrupt && (
                      <span className="rounded bg-rose-500/30 px-1 font-bold text-rose-200">파산</span>
                    )}
                  </div>
                </div>
              );
            })}
          </section>

          {/* 7x7 Responsive Perimeter World Board */}
          <section
            aria-label="부루마블 24칸 세계 보드"
            className="relative grid w-full max-w-[min(95vw,560px)] aspect-square grid-cols-7 grid-rows-7 gap-[2px] sm:gap-1 rounded-2xl border-2 border-[#D4AF37]/45 bg-[#0A1913] p-1 sm:p-1.5 shadow-[0_18px_48px_rgba(0,0,0,0.8)]"
          >
            {snapshot.board.map((tile) => {
              const { row, col } = getGridCoordsForTile(tile.index);
              const ownerIdx = tile.ownerSeatIndex;
              const ownerColor = ownerIdx !== null ? PLAYER_COLORS[ownerIdx % PLAYER_COLORS.length] : null;
              const isOlympic = snapshot.olympicTileIndex === tile.index;
              const canWarp = isMyTurn && snapshot.phase === 'WORLD_TRAVEL';
              const tokensHere = snapshot.seats.filter(
                (s): s is NonNullable<typeof s> => Boolean(s && s.inMatch && !s.bankrupt && s.position === tile.index)
              );

              const tileBody = (
                <div
                  className={`relative flex h-full w-full flex-col justify-between overflow-hidden rounded-[6px] border p-0.5 sm:p-1 text-center transition-all ${
                    ownerColor ? `${ownerColor.border} bg-[#11261C]` : 'border-white/15 bg-[#0D1E16]'
                  } ${canWarp ? 'ring-2 ring-[#F5E0A3] animate-pulse cursor-pointer hover:bg-[#1A392B]' : ''} ${
                    isOlympic ? 'shadow-[inset_0_0_10px_rgba(251,191,36,0.45)]' : ''
                  }`}
                >
                  {/* Color Group Header Bar */}
                  <div className={`h-1 sm:h-1.5 w-full rounded-sm ${GROUP_BAR_COLOR[tile.colorGroup]}`} />

                  <div className="flex flex-col items-center justify-center leading-none">
                    <span className="text-[11px] sm:text-sm leading-none">{tile.flagOrIcon}</span>
                    <span className="mt-0.5 w-full truncate text-[8px] sm:text-[10px] font-bold text-white">
                      {tile.nameKo}
                    </span>
                  </div>

                  {/* Ownership / Buildings / Price */}
                  <div className="flex items-center justify-center gap-0.5 text-[7px] sm:text-[9px] font-bold leading-none">
                    {tile.level > 0 ? (
                      <span className={`${ownerColor?.text ?? 'text-[#F5E0A3]'} flex items-center gap-0.5`}>
                        {tile.level === 4 ? '🏨' : tile.level === 3 ? '🏢' : tile.level === 2 ? '🏠' : '🚩'}
                        {isOlympic && <span>×2</span>}
                      </span>
                    ) : tile.landCostMult > 0 ? (
                      <span className="text-[#9AA8A0] tabular-nums">
                        {(tile.landCostMult * snapshot.ante).toLocaleString()}
                      </span>
                    ) : tile.kind === 'TAX' ? (
                      <span className="text-amber-300 tabular-nums">{snapshot.welfarePot.toLocaleString()}</span>
                    ) : (
                      <span className="text-[#D4AF37]/80">특수</span>
                    )}
                  </div>

                  {/* Player Pawns on Tile (top-right corner so city name & price stay legible) */}
                  {tokensHere.length > 0 && (
                    <div className="pointer-events-none absolute top-1.5 sm:top-2 right-0.5 z-20 flex max-w-[85%] flex-wrap items-center justify-end gap-[2px]">
                      {tokensHere.map((tok) => {
                        const c = PLAYER_COLORS[tok.seatIndex % PLAYER_COLORS.length];
                        return (
                          <span
                            key={tok.playerId}
                            className={`animate-pawn-hop h-2.5 w-2.5 sm:h-3 sm:w-3 rounded-full border border-white ring-1 ring-black/70 shadow-md ${c.bg}`}
                            title={tok.name}
                          />
                        );
                      })}
                    </div>
                  )}
                </div>
              );

              return (
                <div key={tile.index} style={{ gridRow: row, gridColumn: col }} className="min-w-0 min-h-0">
                  {canWarp ? (
                    <button
                      type="button"
                      onClick={() => onWorldTravel(tile.index)}
                      aria-label={`${tile.nameKo}로 우주여행`}
                      className="h-full w-full focus:outline-none"
                    >
                      {tileBody}
                    </button>
                  ) : (
                    tileBody
                  )}
                </div>
              );
            })}

            {/* Center 5x5 World Map Arena */}
            <div
              style={{ gridRow: '2 / 7', gridColumn: '2 / 7' }}
              className="relative flex flex-col items-center justify-between overflow-hidden rounded-xl border border-[#D4AF37]/35 bg-[#081711] p-2 sm:p-4 text-center"
            >
              <img
                src="/src/assets/images/bluemarble_world_map_1797466304721.jpg"
                alt="세계 지도 보드"
                referrerPolicy="no-referrer"
                className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-30"
              />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#07150F]/80 via-[#081B13]/55 to-[#06120D]/90" />

              {burstCue && (
                <ImpactBurst
                  burstKey={burstCue.key}
                  label={burstCue.label}
                  tone={burstCue.tone}
                  heavy={burstCue.heavy}
                />
              )}

              <div className="relative z-10 w-full space-y-1">
                <div className="text-[10px] sm:text-xs font-extrabold tracking-widest text-[#D4AF37] uppercase">
                  ROYAL WORLD TOUR
                </div>
                <div className="rounded-lg border border-white/10 bg-black/45 px-2 py-1 text-[10px] sm:text-xs font-bold text-[#F5E0A3] line-clamp-2">
                  {snapshot.lastEventBanner ?? '세계 도시를 선점하고 랜드마크를 건설하세요!'}
                </div>
              </div>

              {/* Animated Dice Pair */}
              <div className="relative z-10 flex flex-col items-center gap-1.5 my-1">
                <div className="flex items-center gap-2.5 sm:gap-3.5">
                  <MiniDiceFace value={snapshot.dice[0]} rollingKey={diceAnimKey} />
                  <MiniDiceFace value={snapshot.dice[1]} rollingKey={diceAnimKey + 100} />
                </div>
                <div className="text-[10px] sm:text-xs font-bold text-white tabular-nums">
                  합계 {snapshot.dice[0] + snapshot.dice[1]}
                  {snapshot.dice[0] === snapshot.dice[1] && snapshot.roundNumber > 0 ? ' (더블!)' : ''}
                </div>
              </div>

              {/* Quick Center Turn Cue */}
              <div className="relative z-10 flex flex-wrap items-center justify-center gap-1.5">
                {snapshot.phase === 'GAME_OVER' ? (
                  <div className="inline-flex items-center gap-1 rounded-lg border border-[#F5E0A3] bg-amber-500/25 px-3 py-1.5 text-xs sm:text-sm font-black text-[#FFF4D2]">
                    <Trophy className="h-4 w-4" />
                    <span>{snapshot.winnerName} 최종 우승!</span>
                  </div>
                ) : (
                  <span className="rounded-md bg-white/10 px-2.5 py-1 text-[10px] sm:text-xs font-bold text-[#E6EDE9]">
                    {currentSeat ? `${currentSeat.name}님의 차례` : '게임 시작 대기'}
                  </span>
                )}
              </div>
            </div>
          </section>
        </main>

        {/* Bottom Interactive Control Dock (Always Crisp & >=44px Tap Targets on Mobile!) */}
        <footer className="relative z-20 border-t border-[#D4AF37]/25 bg-[#07140F]/95 px-3 py-2.5 sm:px-5 backdrop-blur-md">
          {snapshot.paused ? (
            <div className="flex items-center justify-center gap-2 py-1 text-xs font-bold text-amber-200">
              <Pause className="h-4 w-4" />
              <span>일시정지 중</span>
            </div>
          ) : isMyTurn && snapshot.phase === 'ROLL_DICE' ? (
            <div className="mx-auto flex max-w-2xl flex-wrap items-center justify-center gap-2">
              {mySeat && mySeat.islandTurnsLeft > 0 && mySeat.escapeCards === 0 && (
                <button
                  type="button"
                  onClick={() => onRollDice(true)}
                  disabled={mySeat.chips < snapshot.ante * 3}
                  className="min-h-[44px] rounded-xl border border-amber-400/60 bg-amber-950/60 px-4 py-2 text-xs sm:text-sm font-bold text-amber-200 disabled:opacity-40"
                >
                  보석금 탈출 ({(snapshot.ante * 3).toLocaleString()})
                </button>
              )}
              <button
                type="button"
                data-marble-roll="true"
                onClick={() => onRollDice(false)}
                className="inline-flex min-h-[44px] flex-1 max-w-xs items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#F3CE63] px-5 py-2.5 text-sm font-extrabold text-[#09120E] shadow-lg active:scale-95"
              >
                <Dice5 className="h-4 w-4" />
                <span>주사위 굴리기</span>
              </button>
            </div>
          ) : isMyTurn && snapshot.phase === 'BUY_OR_BUILD' && landedTile ? (
            <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-center gap-2">
              <span className="text-xs font-bold text-[#F5E0A3] mr-1">
                {landedTile.flagOrIcon} {landedTile.nameKo}:
              </span>
              {myBuildOptions.map((opt) => (
                <button
                  key={opt.level}
                  type="button"
                  data-marble-buy={opt.level}
                  disabled={!mySeat || mySeat.chips < opt.cost}
                  onClick={() => onBuyOrBuild(opt.level)}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs sm:text-sm font-extrabold text-[#042114] hover:bg-emerald-400 disabled:opacity-40"
                >
                  <Building2 className="h-3.5 w-3.5" />
                  <span>
                    {opt.label} ({opt.cost.toLocaleString()})
                  </span>
                </button>
              ))}
              <button
                type="button"
                data-marble-skip="true"
                onClick={() => onBuyOrBuild(0)}
                className="min-h-[44px] rounded-xl border border-white/20 bg-white/10 px-4 py-2 text-xs sm:text-sm font-bold text-white hover:bg-white/15"
              >
                패스 (건설 안 함)
              </button>
            </div>
          ) : isMyTurn && snapshot.phase === 'WORLD_TRAVEL' ? (
            <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-center gap-2">
              <span className="inline-flex items-center gap-1 text-xs font-extrabold text-[#F5E0A3]">
                <Rocket className="h-4 w-4" />
                <span>우주여행! 보드 위 원하는 도시를 터치하거나 바로 이동:</span>
              </span>
              <button
                type="button"
                onClick={() => onWorldTravel(0)}
                className="min-h-[40px] rounded-lg bg-[#D4AF37] px-3 py-1.5 text-xs font-extrabold text-[#09120E]"
              >
                🏁 출발지 (월급)
              </button>
              <button
                type="button"
                onClick={() => onWorldTravel(23)}
                className="min-h-[40px] rounded-lg border border-fuchsia-400/60 bg-fuchsia-950/60 px-3 py-1.5 text-xs font-bold text-fuchsia-200"
              >
                🇰🇷 서울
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
                    className="rounded-lg border border-white/12 bg-[#0D2118] px-2.5 py-1.5 text-[11px] font-semibold text-[#D4DDD8]"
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
                    disabled={activeSeatsCount < 2}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#D4AF37] px-3.5 py-2 text-xs font-extrabold text-[#09120E]"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>{snapshot.phase === 'WAITING' ? '게임 시작' : '새 매치 시작'}</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </footer>

        {/* Golden Key 3D Reveal Modal */}
        {snapshot.phase === 'GOLDEN_KEY_MODAL' && snapshot.activeGoldenKey && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="황금열쇠 카드"
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/78 p-4"
          >
            <div className="card-flip-perspective w-full max-w-xs">
              <div
                key={snapshot.activeGoldenKey.id + snapshot.roundNumber}
                className="card-flip-inner rounded-2xl border-2 border-[#F5E0A3] bg-gradient-to-b from-[#2A1F0A] to-[#120D04] p-5 text-center shadow-2xl"
              >
                <div className="mx-auto h-36 w-28 overflow-hidden rounded-xl border border-[#D4AF37]/70 shadow-lg">
                  <img
                    src="/src/assets/images/bluemarble_golden_key_1797466305182.jpg"
                    alt="황금열쇠"
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                </div>
                <div className="mt-3 inline-flex items-center gap-1 text-xs font-extrabold text-[#D4AF37]">
                  <KeyRound className="h-3.5 w-3.5" />
                  <span>GOLDEN KEY</span>
                </div>
                <h2 className="mt-1 text-lg font-extrabold text-white">{snapshot.activeGoldenKey.titleKo}</h2>
                <p className="mt-1.5 text-xs leading-relaxed text-[#E5DEC9]">
                  {snapshot.activeGoldenKey.descriptionKo}
                </p>
                {isMyTurn ? (
                  <button
                    type="button"
                    data-marble-key-ok="true"
                    onClick={onAckGoldenKey}
                    className="mt-4 min-h-[44px] w-full rounded-xl bg-[#D4AF37] px-4 py-2.5 text-sm font-extrabold text-[#09120E] hover:bg-[#E2BE4C]"
                  >
                    효과 적용 (확인)
                  </button>
                ) : (
                  <div className="mt-4 text-xs font-semibold text-[#F5E0A3]">
                    {currentSeat?.name}님이 황금열쇠를 확인 중...
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Drawer */}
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

      <SideRankingsPanel gameType="bluemarble" currentHandHint={mySummaryHint} variant="emerald" />
    </div>
  );
};
