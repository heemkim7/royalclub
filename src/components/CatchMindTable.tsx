import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Eraser, Palette, Play, RotateCcw, Send, SkipForward, Trash2, Trophy, Users } from 'lucide-react';
import type { CatchMindDrawOp, CatchMindStroke } from '../games/catchMind';
import type { CatchMindSnapshot } from '../games/snapshotTypes';
import { ImpactBurst } from './TactileEffects';

interface CatchMindTableProps {
  snapshot: CatchMindSnapshot;
  onSelectWord: (choiceIndex: number) => void;
  onSendDraw: (op: CatchMindDrawOp) => void;
  onSendGuess: (text: string) => void;
  onSkipRound: () => void;
  subscribeDraw: (cb: (op: CatchMindDrawOp) => void) => () => void;
  onStartGame: () => void;
  onNextHand: () => void;
  onAddBot: () => void;
  onSitDown: (seatIndex: number) => void;
  soundMuted: boolean;
}

const BRUSH_COLORS = [
  '#111827',
  '#EF4444',
  '#F97316',
  '#EAB308',
  '#22C55E',
  '#3B82F6',
  '#8B5CF6',
  '#EC4899',
  '#92400E',
];

const BRUSH_WIDTHS = [3, 6, 12, 20];

const CANVAS_W = 1000;
const CANVAS_H = 620;
const FLUSH_INTERVAL_MS = 65;
const MAX_POINTS_PER_BATCH = 40; // 40 pairs = 80 ints, tiny payload (< 500 bytes)

function renderStroke(ctx: CanvasRenderingContext2D, stroke: CatchMindStroke): void {
  const pts = stroke.points;
  if (pts.length < 2) return;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = stroke.eraser ? '#FFFFFF' : stroke.color;
  ctx.fillStyle = stroke.eraser ? '#FFFFFF' : stroke.color;
  const lineW = (stroke.width / 1000) * CANVAS_W * 1.45;
  ctx.lineWidth = lineW;

  const toX = (nx: number) => (nx / 1000) * CANVAS_W;
  const toY = (ny: number) => (ny / 1000) * CANVAS_H;

  if (pts.length === 2) {
    ctx.beginPath();
    ctx.arc(toX(pts[0]), toY(pts[1]), Math.max(1.5, lineW / 2), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  ctx.beginPath();
  ctx.moveTo(toX(pts[0]), toY(pts[1]));
  for (let i = 2; i + 1 < pts.length; i += 2) {
    ctx.lineTo(toX(pts[i]), toY(pts[i + 1]));
  }
  ctx.stroke();
  ctx.restore();
}

function redrawAllStrokes(canvas: HTMLCanvasElement | null, strokes: CatchMindStroke[]): void {
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  for (const st of strokes) {
    renderStroke(ctx, st);
  }
}

export const CatchMindTable: React.FC<CatchMindTableProps> = ({
  snapshot,
  onSelectWord,
  onSendDraw,
  onSendGuess,
  onSkipRound,
  subscribeDraw,
  onStartGame,
  onNextHand,
  onAddBot,
  onSitDown,
}) => {
  const [color, setColor] = useState('#111827');
  const [width, setWidth] = useState(6);
  const [eraser, setEraser] = useState(false);
  const [guessInput, setGuessInput] = useState('');
  const [remainingSec, setRemainingSec] = useState(0);
  const [burstKey, setBurstKey] = useState(0);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const strokesRef = useRef<CatchMindStroke[]>([]);
  const activeStrokeIdRef = useRef<string | null>(null);
  const pendingPointsRef = useRef<number[]>([]);
  const flushTimerRef = useRef<number | null>(null);
  const isDrawingRef = useRef(false);
  const lastRoundKeyRef = useRef<string>('');
  const lastSoundSeqRef = useRef<number>(0);

  const isDrawer = snapshot.youSeatIndex >= 0 && snapshot.youSeatIndex === snapshot.drawerSeatIndex;
  const canDraw = snapshot.phase === 'DRAWING' && isDrawer && !snapshot.paused;
  const mySeat = snapshot.youSeatIndex >= 0 ? snapshot.seats[snapshot.youSeatIndex] : null;
  const canGuess =
    snapshot.phase === 'DRAWING' &&
    snapshot.youSeatIndex >= 0 &&
    !isDrawer &&
    !snapshot.paused &&
    Boolean(mySeat?.inRound);

  // Sync countdown timer
  useEffect(() => {
    const tick = () => {
      if (!snapshot.turnDeadline) {
        setRemainingSec(0);
        return;
      }
      const skew = snapshot.serverNow - Date.now();
      const left = Math.max(0, Math.ceil((snapshot.turnDeadline - (Date.now() + skew)) / 1000));
      setRemainingSec(left);
    };
    tick();
    const id = window.setInterval(tick, 250);
    return () => window.clearInterval(id);
  }, [snapshot.turnDeadline, snapshot.serverNow]);

  // Burst feedback on correct answer / match win
  useEffect(() => {
    const ev = snapshot.lastSoundEvent;
    if (!ev || ev.seq <= lastSoundSeqRef.current) return;
    lastSoundSeqRef.current = ev.seq;
    if (ev.kind === 'correct' || ev.kind === 'match_win') {
      setBurstKey((k) => k + 1);
    }
  }, [snapshot.lastSoundEvent]);

  // Replay snapshot strokes on mount, round change, or reconnect recovery
  useEffect(() => {
    const roundKey = `${snapshot.roomId}:${snapshot.matchNumber}:${snapshot.roundNumber}:${snapshot.phase}`;
    const localEmpty = strokesRef.current.length === 0 && snapshot.strokes.length > 0;
    const clearedOnServer = snapshot.strokes.length === 0 && strokesRef.current.length > 0 && !isDrawingRef.current;
    if (lastRoundKeyRef.current !== roundKey || localEmpty || clearedOnServer || (!isDrawer && snapshot.strokes.length !== strokesRef.current.length && snapshot.strokeSeq > 0)) {
      lastRoundKeyRef.current = roundKey;
      strokesRef.current = snapshot.strokes.map((s) => ({ ...s, points: [...s.points] }));
      redrawAllStrokes(canvasRef.current, strokesRef.current);
    }
  }, [snapshot.roomId, snapshot.matchNumber, snapshot.roundNumber, snapshot.phase, snapshot.strokes, snapshot.strokeSeq, isDrawer]);

  // Subscribe to live stroke ops from server
  useEffect(() => {
    return subscribeDraw((op) => {
      if (isDrawer) return; // drawer renders locally immediately
      if (op.op === 'clear') {
        strokesRef.current = [];
        redrawAllStrokes(canvasRef.current, []);
        return;
      }
      if (op.op === 'undo') {
        strokesRef.current.pop();
        redrawAllStrokes(canvasRef.current, strokesRef.current);
        return;
      }
      if (op.op === 'start' && op.strokeId && Array.isArray(op.points) && op.points.length >= 2) {
        const stroke: CatchMindStroke = {
          id: op.strokeId,
          color: op.color || '#111827',
          width: op.width || 6,
          eraser: Boolean(op.eraser),
          points: [...op.points],
        };
        strokesRef.current.push(stroke);
        const ctx = canvasRef.current?.getContext('2d');
        if (ctx) renderStroke(ctx, stroke);
        return;
      }
      if (op.op === 'append' && op.strokeId && Array.isArray(op.points) && op.points.length >= 2) {
        const target = [...strokesRef.current].reverse().find((s) => s.id === op.strokeId);
        if (!target) return;
        const prevLen = target.points.length;
        for (let i = 0; i < op.points.length; i++) target.points.push(op.points[i]);
        const ctx = canvasRef.current?.getContext('2d');
        if (ctx && prevLen >= 2) {
          const seg: CatchMindStroke = {
            ...target,
            points: [target.points[prevLen - 2], target.points[prevLen - 1], ...op.points],
          };
          renderStroke(ctx, seg);
        } else {
          redrawAllStrokes(canvasRef.current, strokesRef.current);
        }
      }
    });
  }, [subscribeDraw, isDrawer]);

  const flushPendingPoints = useCallback(() => {
    if (flushTimerRef.current !== null) {
      window.clearTimeout(flushTimerRef.current);
      flushTimerRef.current = null;
    }
    const sid = activeStrokeIdRef.current;
    const pts = pendingPointsRef.current;
    if (!sid || pts.length < 2) return;
    while (pts.length >= 2) {
      const chunk = pts.splice(0, MAX_POINTS_PER_BATCH * 2);
      onSendDraw({ op: 'append', strokeId: sid, points: chunk });
    }
  }, [onSendDraw]);

  useEffect(() => {
    return () => {
      if (flushTimerRef.current !== null) window.clearTimeout(flushTimerRef.current);
    };
  }, []);

  const getNormalizedCoords = (e: React.PointerEvent<HTMLCanvasElement>): [number, number] | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const nx = Math.max(0, Math.min(1000, Math.round(((e.clientX - rect.left) / rect.width) * 1000)));
    const ny = Math.max(0, Math.min(1000, Math.round(((e.clientY - rect.top) / rect.height) * 1000)));
    return [nx, ny];
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!canDraw) return;
    const coords = getNormalizedCoords(e);
    if (!coords) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const strokeId = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    activeStrokeIdRef.current = strokeId;
    isDrawingRef.current = true;
    pendingPointsRef.current = [];

    const stroke: CatchMindStroke = {
      id: strokeId,
      color: eraser ? '#FFFFFF' : color,
      width,
      eraser,
      points: [coords[0], coords[1]],
    };
    strokesRef.current.push(stroke);
    const ctx = canvasRef.current?.getContext('2d');
    if (ctx) renderStroke(ctx, stroke);

    onSendDraw({
      op: 'start',
      strokeId,
      color: stroke.color,
      width: stroke.width,
      eraser: stroke.eraser,
      points: [coords[0], coords[1]],
    });
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!canDraw || !isDrawingRef.current || !activeStrokeIdRef.current) return;
    const coords = getNormalizedCoords(e);
    if (!coords) return;
    const currentStroke = strokesRef.current[strokesRef.current.length - 1];
    if (!currentStroke || currentStroke.id !== activeStrokeIdRef.current) return;

    const len = currentStroke.points.length;
    const prevX = currentStroke.points[len - 2];
    const prevY = currentStroke.points[len - 1];
    // Skip ultra-tiny jitter to keep payload compact
    if (Math.abs(coords[0] - prevX) + Math.abs(coords[1] - prevY) < 4) return;

    currentStroke.points.push(coords[0], coords[1]);
    const ctx = canvasRef.current?.getContext('2d');
    if (ctx) {
      renderStroke(ctx, { ...currentStroke, points: [prevX, prevY, coords[0], coords[1]] });
    }

    pendingPointsRef.current.push(coords[0], coords[1]);
    if (pendingPointsRef.current.length >= MAX_POINTS_PER_BATCH * 2) {
      flushPendingPoints();
    } else if (flushTimerRef.current === null) {
      flushTimerRef.current = window.setTimeout(flushPendingPoints, FLUSH_INTERVAL_MS);
    }
  };

  const handlePointerUp = () => {
    if (!isDrawingRef.current) return;
    flushPendingPoints();
    isDrawingRef.current = false;
    activeStrokeIdRef.current = null;
  };

  const handleUndo = () => {
    if (!canDraw) return;
    strokesRef.current.pop();
    redrawAllStrokes(canvasRef.current, strokesRef.current);
    onSendDraw({ op: 'undo' });
  };

  const handleClear = () => {
    if (!canDraw) return;
    strokesRef.current = [];
    redrawAllStrokes(canvasRef.current, []);
    onSendDraw({ op: 'clear' });
  };

  const handleGuessSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = guessInput.trim();
    if (!clean) return;
    onSendGuess(clean);
    setGuessInput('');
  };

  const activePlayers = useMemo(
    () => snapshot.seats.filter((s): s is NonNullable<typeof s> => Boolean(s)),
    [snapshot.seats]
  );
  const drawerName =
    snapshot.drawerSeatIndex >= 0 ? snapshot.seats[snapshot.drawerSeatIndex]?.name ?? '출제자' : '대기';
  const sortedStandings = useMemo(
    () => [...activePlayers].sort((a, b) => b.totalScore - a.totalScore),
    [activePlayers]
  );
  const recentGuesses = useMemo(
    () => snapshot.chatMessages.slice(-8),
    [snapshot.chatMessages]
  );

  return (
    <div className="relative flex flex-col w-full h-full min-h-0 max-w-6xl mx-auto px-2 sm:px-4 py-2 gap-2 text-stone-100 select-none">
      {burstKey > 0 && <ImpactBurst burstKey={burstKey} label="정답!" tone="emerald" />}

      {/* Top Info Ribbon */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-slate-900/90 border border-pink-400/25 px-3 py-2 shadow-lg">
        <div className="flex items-center gap-2 min-w-0">
          <span className="px-2 py-0.5 rounded-lg bg-pink-500/20 border border-pink-400/40 text-pink-200 text-[11px] font-bold shrink-0">
            R{snapshot.roundNumber || 1}/{snapshot.maxRounds || '-'}
          </span>
          {snapshot.currentCategory && (
            <span className="px-2 py-0.5 rounded-lg bg-amber-500/15 border border-amber-400/35 text-amber-200 text-[11px] font-semibold shrink-0">
              {snapshot.currentCategory}
            </span>
          )}
          <div className="text-xs sm:text-sm font-bold text-white truncate">
            {snapshot.phase === 'WAITING' && '캐치마인드 · 플레이어 대기'}
            {snapshot.phase === 'WORD_SELECT' &&
              (isDrawer ? '제시어를 선택하세요!' : `${drawerName}님이 제시어 선택 중...`)}
            {snapshot.phase === 'DRAWING' && (
              isDrawer ? (
                <span className="text-emerald-300">제시어: {snapshot.currentWord}</span>
              ) : (
                <span className="tracking-widest text-amber-300">
                  {snapshot.hintLevel >= 1 && snapshot.hintMask
                    ? snapshot.hintMask
                    : `${snapshot.wordLength}글자 · 그림을 보고 맞히세요!`}
                </span>
              )
            )}
            {snapshot.phase === 'ROUND_END' &&
              `정답: ${snapshot.lastRoundSummary?.word ?? snapshot.currentWord ?? ''}`}
            {snapshot.phase === 'GAME_OVER' && `우승: ${snapshot.winnerNames.join(', ')}`}
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {snapshot.turnDeadline && (
            <span
              className={`px-2.5 py-0.5 rounded-lg text-xs font-mono font-bold border ${
                remainingSec <= 15
                  ? 'bg-rose-500/25 border-rose-400 text-rose-200 animate-pulse'
                  : remainingSec <= 30
                    ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                    : 'bg-slate-800 border-slate-600 text-slate-200'
              }`}
            >
              {remainingSec}s
            </span>
          )}
          <span className="text-[11px] text-amber-300 font-semibold hidden sm:inline">
            상금 {snapshot.pot.toLocaleString()}
          </span>
        </div>
      </div>

      {/* Main Content Area: Scoreboard + Canvas + Mini Chat */}
      <div className="flex flex-col lg:grid lg:grid-cols-[200px_1fr_210px] gap-2 flex-1 min-h-0">
        {/* Player Strip (Horizontal on mobile, Sidebar on desktop) */}
        <div className="flex shrink-0 lg:flex-col gap-1.5 overflow-x-auto lg:overflow-y-auto pb-0.5 lg:pb-0">
          {snapshot.seats.map((seat, idx) => {
            if (!seat) {
              return (
                <button
                  key={`empty-${idx}`}
                  type="button"
                  onClick={() => onSitDown(idx)}
                  className="shrink-0 lg:w-full rounded-xl border border-dashed border-slate-600/70 bg-slate-900/40 hover:bg-slate-800/60 px-2.5 py-1.5 text-[11px] text-slate-400 transition"
                >
                  + 좌석 {idx + 1}
                </button>
              );
            }
            return (
              <div
                key={seat.playerId}
                className={`shrink-0 min-w-[116px] lg:min-w-0 rounded-xl px-2.5 py-1.5 border transition ${
                  seat.isDrawer
                    ? 'bg-pink-500/20 border-pink-400 shadow-md shadow-pink-950/50'
                    : seat.guessedThisRound
                      ? 'bg-emerald-500/20 border-emerald-400/70'
                      : 'bg-slate-900/75 border-slate-700/70'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-bold truncate text-white">
                    {seat.isDrawer ? '🎨 ' : seat.guessedThisRound ? '✅ ' : ''}
                    {seat.name}
                  </span>
                  <span className="text-xs font-mono font-bold text-amber-300 shrink-0">
                    {seat.totalScore}점
                  </span>
                </div>
                <div className="flex items-center justify-between text-[10px] text-slate-400 mt-0.5 truncate">
                  <span className="truncate">{seat.lastActionText || (seat.connected ? '대기' : '연결끊김')}</span>
                  {seat.roundScoreDelta > 0 && (
                    <span className="text-emerald-300 font-bold shrink-0">+{seat.roundScoreDelta}</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Center Canvas */}
        <div className="relative flex flex-col flex-1 min-h-0 gap-1.5">
          <div className="relative flex-1 w-full rounded-2xl overflow-hidden border-2 border-amber-300/40 bg-white shadow-2xl">
            <canvas
              ref={canvasRef}
              width={CANVAS_W}
              height={CANVAS_H}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              style={{ touchAction: 'none' }}
              className={`w-full h-full block bg-white ${canDraw ? 'cursor-crosshair' : 'cursor-default'}`}
            />

            {/* Phase Overlays */}
            {snapshot.phase === 'WAITING' && (
              <div className="absolute inset-0 bg-slate-950/75 backdrop-blur-sm flex flex-col items-center justify-center p-4 text-center gap-3">
                <Palette className="w-10 h-10 text-pink-400" />
                <div className="text-lg font-extrabold text-white">캐치마인드 로비</div>
                <div className="text-xs text-slate-300 max-w-xs">
                  출제자의 실시간 그림을 보고 정답을 맞혀보세요! (2~8인)
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={onAddBot}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 px-3.5 py-2 text-xs font-bold text-slate-100"
                  >
                    <Users className="w-3.5 h-3.5" /> AI 봇 추가
                  </button>
                  <button
                    type="button"
                    onClick={onStartGame}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-pink-500 hover:bg-pink-400 px-5 py-2 text-xs font-extrabold text-white shadow-lg"
                  >
                    <Play className="w-3.5 h-3.5" /> 게임 시작
                  </button>
                </div>
              </div>
            )}

            {snapshot.phase === 'WORD_SELECT' && (
              <div className="absolute inset-0 bg-slate-950/75 backdrop-blur-sm flex flex-col items-center justify-center p-4 text-center gap-3">
                {isDrawer && snapshot.wordChoices ? (
                  <>
                    <div className="text-sm sm:text-base font-extrabold text-amber-300">
                      그릴 제시어를 선택하세요 ({remainingSec}초)
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 w-full max-w-md">
                      {snapshot.wordChoices.map((choice, idx) => (
                        <button
                          key={choice.word}
                          type="button"
                          onClick={() => onSelectWord(idx)}
                          className="rounded-xl bg-gradient-to-b from-slate-800 to-slate-900 hover:from-pink-600 hover:to-rose-700 border border-pink-400/50 px-3 py-3 text-center transition shadow-md"
                        >
                          <div className="text-[10px] text-pink-200 font-semibold">{choice.category}</div>
                          <div className="text-base font-extrabold text-white mt-0.5">{choice.word}</div>
                        </button>
                      ))}
                    </div>
                  </>
                ) : (
                  <>
                    <Palette className="w-9 h-9 text-pink-300 animate-bounce" />
                    <div className="text-sm sm:text-base font-bold text-white">
                      {drawerName}님이 제시어를 고르고 있어요...
                    </div>
                  </>
                )}
              </div>
            )}

            {snapshot.phase === 'ROUND_END' && snapshot.lastRoundSummary && (
              <div className="absolute inset-0 bg-slate-950/80 backdrop-blur-sm flex flex-col items-center justify-center p-4 text-center gap-2">
                <div className="text-xs font-semibold text-pink-300">
                  라운드 {snapshot.lastRoundSummary.roundNumber} 종료
                </div>
                <div className="text-2xl font-extrabold text-amber-300">
                  정답: {snapshot.lastRoundSummary.word}
                </div>
                <div className="text-xs text-slate-300">
                  출제자 {snapshot.lastRoundSummary.drawerName} (+{snapshot.lastRoundSummary.drawerPoints}점)
                </div>
                {snapshot.lastRoundSummary.winners.length > 0 ? (
                  <div className="flex flex-wrap justify-center gap-1.5 mt-1">
                    {snapshot.lastRoundSummary.winners.map((w) => (
                      <span
                        key={w.playerId}
                        className="px-2.5 py-1 rounded-lg bg-emerald-500/20 border border-emerald-400/60 text-emerald-200 text-xs font-bold"
                      >
                        {w.order}등 {w.name} (+{w.points}점)
                      </span>
                    ))}
                  </div>
                ) : (
                  <div className="text-xs text-rose-300 mt-1">이번 라운드는 정답자가 없습니다.</div>
                )}
              </div>
            )}

            {snapshot.phase === 'GAME_OVER' && (
              <div className="absolute inset-0 bg-slate-950/85 backdrop-blur-sm flex flex-col items-center justify-center p-4 text-center gap-3">
                <Trophy className="w-10 h-10 text-amber-400" />
                <div className="text-xl font-extrabold text-amber-300">
                  최종 우승: {snapshot.winnerNames.join(', ')}
                </div>
                <div className="flex flex-col gap-1 w-full max-w-xs">
                  {sortedStandings.slice(0, 5).map((s, idx) => (
                    <div
                      key={s.playerId}
                      className="flex items-center justify-between rounded-lg bg-slate-800/80 px-3 py-1 text-xs"
                    >
                      <span className="font-bold text-white">
                        {idx + 1}. {s.name}
                      </span>
                      <span className="font-mono text-amber-300">{s.totalScore}점</span>
                    </div>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={onNextHand}
                  className="rounded-xl bg-amber-500 hover:bg-amber-400 px-5 py-2 text-xs font-extrabold text-slate-950"
                >
                  새 매치 시작
                </button>
              </div>
            )}
          </div>

          {/* Drawing Toolbar (for drawer) */}
          {canDraw && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-900/90 border border-slate-700/80 px-2.5 py-1.5">
              <div className="flex items-center gap-1.5 flex-wrap">
                {BRUSH_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    aria-label={`color-${c}`}
                    onClick={() => {
                      setEraser(false);
                      setColor(c);
                    }}
                    className={`w-6 h-6 rounded-full border-2 transition ${
                      !eraser && color === c ? 'border-white scale-110' : 'border-slate-600'
                    }`}
                    style={{ backgroundColor: c }}
                  />
                ))}
                <button
                  type="button"
                  onClick={() => setEraser((v) => !v)}
                  className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold border ${
                    eraser
                      ? 'bg-pink-500 border-pink-300 text-white'
                      : 'bg-slate-800 border-slate-600 text-slate-200'
                  }`}
                >
                  <Eraser className="w-3.5 h-3.5" /> 지우개
                </button>
              </div>
              <div className="flex items-center gap-1.5">
                {BRUSH_WIDTHS.map((w) => (
                  <button
                    key={w}
                    type="button"
                    onClick={() => setWidth(w)}
                    className={`w-7 h-7 rounded-lg flex items-center justify-center border ${
                      width === w ? 'bg-slate-700 border-amber-300' : 'bg-slate-800 border-slate-700'
                    }`}
                  >
                    <span
                      className="rounded-full bg-white"
                      style={{ width: Math.min(16, Math.max(4, w * 0.8)), height: Math.min(16, Math.max(4, w * 0.8)) }}
                    />
                  </button>
                ))}
                <button
                  type="button"
                  onClick={handleUndo}
                  title="되돌리기"
                  className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-200"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={handleClear}
                  title="전체 지우기"
                  className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-700 border border-slate-600 text-slate-200"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={onSkipRound}
                  title="라운드 패스"
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-[11px] font-bold text-slate-200"
                >
                  <SkipForward className="w-3 h-3" /> 패스
                </button>
              </div>
            </div>
          )}

          {/* Guess Input Bar (for guessers / everyone on mobile) */}
          {canGuess && (
            <form onSubmit={handleGuessSubmit} className="flex items-center gap-2">
              <input
                type="text"
                value={guessInput}
                onChange={(e) => setGuessInput(e.target.value)}
                placeholder="정답을 입력하세요 (띄어쓰기 무시)"
                maxLength={40}
                className="flex-1 rounded-xl bg-slate-900 border border-pink-400/40 focus:border-pink-400 focus:outline-none px-3 py-2 text-sm text-white placeholder:text-slate-400"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 rounded-xl bg-pink-500 hover:bg-pink-400 px-4 py-2 text-sm font-bold text-white shrink-0"
              >
                <Send className="w-4 h-4" /> 정답
              </button>
            </form>
          )}
        </div>

        {/* Live Guess & Chat Feed (Desktop sidebar) */}
        <div className="hidden lg:flex flex-col rounded-2xl bg-slate-900/80 border border-slate-700/70 p-2.5 min-h-0">
          <div className="text-xs font-bold text-pink-200 pb-1.5 border-b border-slate-700/70">
            실시간 정답 · 채팅
          </div>
          <div className="flex-1 overflow-y-auto py-2 flex flex-col gap-1.5 text-xs">
            {recentGuesses.length === 0 ? (
              <div className="text-slate-500 text-center py-6">아직 입력된 추측이 없습니다.</div>
            ) : (
              recentGuesses.map((m) => (
                <div
                  key={m.id}
                  className={`rounded-lg px-2 py-1 ${
                    m.isSystem
                      ? 'bg-emerald-500/15 text-emerald-200 font-bold border border-emerald-500/30'
                      : 'bg-slate-800/70 text-slate-200'
                  }`}
                >
                  {!m.isSystem && (
                    <span className="font-bold text-amber-300 mr-1">{m.playerName}:</span>
                  )}
                  <span className="break-words">{m.text}</span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
