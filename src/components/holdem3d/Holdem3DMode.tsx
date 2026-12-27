import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { ActionKind } from '../../poker/types';
import type { HoldemSnapshot } from '../../games/snapshotTypes';
import { resolveIntroPlayback, stageAfterIntroFade } from '../../holdem3d/introLogic';
import { preloadHoldem3DAssets } from '../../holdem3d/preload';
import { Holdem3DWorld, type Holdem3DLabel } from '../../holdem3d/world';
import { pokerSound } from '../../utils/sound';
import { Holdem3DHud } from './Holdem3DHud';

type Stage = 'intro' | 'floor' | 'loading' | 'sitting' | 'playing';

interface Holdem3DModeProps {
  snapshot: HoldemSnapshot | null;
  nickname: string;
  muted: boolean;
  connected: boolean;
  onKeepAlive?: () => void;
  onToggleMuted: () => void;
  onQuickPractice: () => void;
  onCreateFriendRoom: () => void;
  onJoinRoom: (roomId: string) => void;
  onAction: (action: ActionKind, amount?: number) => void;
  onSitDown: (seatIndex: number) => void;
  onRebuy: () => void;
  onRevealCards: () => void;
  onLeaveRoom: () => void;
  onExitMode: () => void;
}

export const Holdem3DMode: React.FC<Holdem3DModeProps> = ({
  snapshot,
  nickname,
  muted,
  connected,
  onKeepAlive,
  onToggleMuted,
  onQuickPractice,
  onCreateFriendRoom,
  onJoinRoom,
  onAction,
  onSitDown,
  onRebuy,
  onRevealCards,
  onLeaveRoom,
  onExitMode,
}) => {
  const recovering = Boolean(snapshot);
  const [stage, setStage] = useState<Stage>(recovering ? 'loading' : 'intro');
  const [introLeaving, setIntroLeaving] = useState(false);
  const [loadLabel, setLoadLabel] = useState('로열 미라지에 도착하는 중');
  const [loadRatio, setLoadRatio] = useState(0);
  const [labels, setLabels] = useState<Holdem3DLabel[]>([]);
  const [fps, setFps] = useState(0);
  const [presented, setPresented] = useState<HoldemSnapshot | null>(null);
  const snapshotQueueRef = useRef<HoldemSnapshot[]>([]);
  const presentedRef = useRef<HoldemSnapshot | null>(null);
  const [holeRevealed, setHoleRevealed] = useState(false);
  const [joinCode, setJoinCode] = useState('');
  const [assetsReady, setAssetsReady] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const worldRef = useRef<Holdem3DWorld | null>(null);
  const lastHandRef = useRef<number>(-1);
  const lastActionKeyRef = useRef<string>('');
  const pendingJoinRef = useRef<null | (() => void)>(null);

  useEffect(() => {
    void preloadHoldem3DAssets((ratio, label) => {
      setLoadRatio(ratio * 0.35);
      setLoadLabel(`미리 불러오는 중 · ${label}`);
    });
  }, []);

  useEffect(() => {
    if (!onKeepAlive) return;
    const id = window.setInterval(() => onKeepAlive(), 5000);
    onKeepAlive();
    return () => window.clearInterval(id);
  }, [onKeepAlive]);

  const intro = resolveIntroPlayback({
    videoAvailable: false,
    reducedMotion: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false,
    mobile: window.matchMedia?.('(max-width: 820px), (max-height: 500px)').matches ?? false,
  });

  useEffect(() => {
    if (snapshot && (stage === 'intro' || stage === 'floor')) {
      setStage('loading');
    }
  }, [snapshot, stage]);

  useEffect(() => {
    if (stage !== 'intro') return;
    const t = window.setTimeout(() => setStage('floor'), intro.kind === 'still-push' ? intro.pushMs : 900);
    return () => window.clearTimeout(t);
  }, [stage, intro.kind, intro.pushMs]);

  const beginLoad = useCallback(() => {
    setStage('loading');
  }, []);

  const canvasActive = true;

  useEffect(() => {
    if (!canvasActive) return;
    const canvas = canvasRef.current;
    if (!canvas || worldRef.current) return;
    const world = new Holdem3DWorld({
      canvas,
      onProgress: (ratio, label) => {
        setLoadRatio(ratio);
        setLoadLabel(label === '완료' ? '착석 준비 완료' : `불러오는 중 · ${label}`);
      },
      onLabels: setLabels,
      onFps: setFps,
      onVisualIdle: () => pumpPresentedRef.current(),
    });
    worldRef.current = world;
    const onReveal = () => setHoleRevealed(true);
    canvas.addEventListener('holdem3d-reveal', onReveal);
    const onResize = () => world.resize();
    window.addEventListener('resize', onResize);
    void preloadHoldem3DAssets().then(() => world.load()).then(() => {
      if (worldRef.current !== world) return;
      setAssetsReady(true);
      if (pendingJoinRef.current) {
        const join = pendingJoinRef.current;
        pendingJoinRef.current = null;
        join();
        world.startSitDown();
        pumpPresentedRef.current();
        setStage('sitting');
        window.setTimeout(() => setStage('playing'), 1600);
      } else if (recovering) {
        world.startSitDown();
        pumpPresentedRef.current();
        setStage('sitting');
        window.setTimeout(() => setStage('playing'), 1600);
      }
    });
    return () => {
      canvas.removeEventListener('holdem3d-reveal', onReveal);
      window.removeEventListener('resize', onResize);
      world.dispose();
      worldRef.current = null;
    };
  }, [canvasActive, recovering]);

  const pumpPresentedRef = useRef<() => void>(() => undefined);
  pumpPresentedRef.current = () => {
    const world = worldRef.current;
    if (!world || world.isVisualBusy()) return;
    const next = snapshotQueueRef.current.shift();
    if (!next) return;
    presentedRef.current = next;
    setPresented(next);
    if (next.youSeatIndex < 0) onSitDown(0);
    const handChanged = next.handNumber !== lastHandRef.current;
    if (handChanged) {
      lastHandRef.current = next.handNumber;
      setHoleRevealed(false);
    }
    const revealed = handChanged ? false : holeRevealed;
    world.setSnapshot(next, revealed);
    world.setHoleRevealed(revealed);
    next.seats.forEach((seat) => {
      if (!seat?.lastAction) return;
      const key = `${next.handNumber}:${seat.playerId}:${seat.lastAction}:${seat.lastActionAmount}`;
      if (lastActionKeyRef.current === key) return;
      lastActionKeyRef.current = key;
      pokerSound.playBettingAction(seat.lastAction, seat.lastActionAmount >= next.settings.bigBlind * 4);
    });
    if (!world.isVisualBusy()) window.setTimeout(() => pumpPresentedRef.current(), 0);
  };

  useEffect(() => {
    if (!snapshot) return;
    snapshotQueueRef.current.push(snapshot);
    pumpPresentedRef.current();
  }, [snapshot, holeRevealed, onSitDown]);

  const finishIntro = () => {
    if (introLeaving) return;
    setIntroLeaving(true);
    window.setTimeout(() => {
      setStage((current) => stageAfterIntroFade(current));
      setIntroLeaving(false);
    }, 720);
  };

  const skipIntro = () => finishIntro();

  const requestJoin = (join: () => void) => {
    pokerSound.unlock();
    const world = worldRef.current;
    if (world && assetsReady) {
      join();
      world.startSitDown();
      setStage('sitting');
      window.setTimeout(() => setStage('playing'), 1600);
      return;
    }
    pendingJoinRef.current = join;
    beginLoad();
  };

  const handleJoinPractice = () => {
    requestJoin(() => onQuickPractice());
  };

  const showFloor = stage === 'floor' || (introLeaving && stage === 'intro');
  const showIntro = stage === 'intro' && !introLeaving;
  const players = snapshot ? snapshot.seats.filter(Boolean).length : 6;
  const blinds = snapshot ? `${snapshot.settings.smallBlind}/${snapshot.settings.bigBlind}` : '50/100';
  const buyin = snapshot ? snapshot.settings.startingChips : 10000;

  return (
    <div className="holdem3d-root relative h-[100dvh] w-full overflow-hidden bg-black font-[Pretendard,sans-serif] text-white">
      <canvas ref={canvasRef} className="absolute inset-0 z-[2] h-full w-full touch-none" />
      {!assetsReady && (
        <div className="pointer-events-none absolute inset-0 z-[3] bg-[#090705]" />
      )}
      {showIntro && (
        <>
          <div className="pointer-events-none absolute inset-0 z-10 bg-gradient-to-t from-black/70 via-transparent to-black/30" />
          <div className="absolute left-5 top-6 z-10">
            <div className="text-xs tracking-[0.28em] text-[#F5E0A3]">ROYAL MIRAGE</div>
            <div className="text-2xl font-bold">로열 미라지</div>
            <div className="mt-1 text-sm text-white/75">라스베이거스 스트립 · 카지노 플로어</div>
          </div>
          <div className="absolute bottom-6 left-5 right-5 z-10 flex items-end justify-between gap-3">
            <div className="w-48">
              <div className="text-[11px] font-extrabold text-[#F5E0A3]">{loadLabel}</div>
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/20">
                <div className="h-full bg-[#D4AF37]" style={{ width: `${Math.round(Math.max(loadRatio, 0.04) * 100)}%` }} />
              </div>
            </div>
            <button
              type="button"
              data-skip-intro="true"
              onClick={skipIntro}
              className="whitespace-nowrap rounded-full border border-white/30 bg-black/45 px-3 py-2 text-sm font-semibold sm:px-4"
            >
              건너뛰기
            </button>
          </div>
        </>
      )}
      {showFloor && (
        <>
          <div className="pointer-events-none absolute inset-0 z-10 bg-gradient-to-t from-black/55 via-transparent to-black/25" />
          <button
            type="button"
            onClick={onExitMode}
            className="absolute left-4 top-4 z-10 rounded-lg border border-white/20 bg-black/45 px-3 py-1.5 text-xs font-bold"
          >
            로비
          </button>
          <div className="absolute inset-x-0 bottom-0 z-10 flex justify-center p-4 sm:p-8">
            <div className="w-full max-w-md rounded-2xl border border-[#D4AF37]/45 bg-[#120E0A]/88 p-5 shadow-2xl backdrop-blur-md">
              <div className="text-[11px] tracking-[0.22em] text-[#F5E0A3]">ROYAL MIRAGE</div>
              <h1 className="mt-1 text-2xl font-extrabold">테이블 3 · 홀덤</h1>
              <dl className="mt-3 grid grid-cols-2 gap-2 text-sm">
                <div className="rounded-lg bg-white/5 px-3 py-2">
                  <dt className="text-[11px] text-white/55">블라인드</dt>
                  <dd className="font-bold tabular-nums">{blinds}</dd>
                </div>
                <div className="rounded-lg bg-white/5 px-3 py-2">
                  <dt className="text-[11px] text-white/55">현재 플레이어</dt>
                  <dd className="font-bold tabular-nums">{players}명</dd>
                </div>
                <div className="col-span-2 rounded-lg bg-white/5 px-3 py-2">
                  <dt className="text-[11px] text-white/55">바이인</dt>
                  <dd className="font-bold tabular-nums">{buyin.toLocaleString()} 칩</dd>
                </div>
              </dl>
              <button
                type="button"
                data-join-table3="true"
                disabled={!connected || !assetsReady}
                onClick={handleJoinPractice}
                className="mt-4 w-full rounded-xl bg-[#D4AF37] py-3 text-base font-extrabold text-[#09120E] disabled:opacity-50"
              >
                참가하기
              </button>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    requestJoin(() => onCreateFriendRoom());
                  }}
                  className="rounded-lg border border-white/20 bg-white/5 py-2 text-xs font-semibold"
                >
                  친구 방 만들기
                </button>
                <div className="flex gap-1">
                  <input
                    value={joinCode}
                    onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                    placeholder="방 코드"
                    className="w-full rounded-lg border border-white/15 bg-black/40 px-2 text-xs"
                    maxLength={8}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!joinCode.trim()) return;
                      requestJoin(() => onJoinRoom(joinCode.trim()));
                    }}
                    className="whitespace-nowrap rounded-lg border border-[#D4AF37]/40 px-2 text-xs font-bold text-[#F5E0A3]"
                  >
                    입장
                  </button>
                </div>
              </div>
              <p className="mt-2 text-[11px] text-white/50">{nickname || '플레이어'} 님, 좌석에 앉으면 1인칭 시점으로 전환됩니다.</p>
            </div>
          </div>
        </>
      )}
      {stage === 'loading' && (
        <div className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-[#090705]/92 text-white">
          <div className="text-[11px] font-extrabold tracking-[0.28em] text-[#F5E0A3]">ROYAL MIRAGE</div>
          <div className="mt-2 text-2xl font-extrabold">로열 미라지</div>
          <div className="mt-1 text-sm text-white/70">테이블 3 · 홀덤 준비 중</div>
          <div className="mt-4 text-sm font-semibold text-[#F5E0A3]">{loadLabel}</div>
          <div className="mt-3 h-2 w-56 overflow-hidden rounded-full bg-white/15">
            <div className="h-full bg-[#D4AF37]" style={{ width: `${Math.round(Math.max(loadRatio, 0.04) * 100)}%` }} />
          </div>
        </div>
      )}
      {presented && (stage === 'playing' || stage === 'sitting') && (
        <Holdem3DHud
          snapshot={presented}
          labels={labels}
          muted={muted}
          holeRevealed={holeRevealed}
          fps={fps}
          onToggleMuted={onToggleMuted}
          onAction={onAction}
          onLeave={() => {
            onLeaveRoom();
            onExitMode();
          }}
          onRebuy={onRebuy}
          onRevealCards={() => {
            setHoleRevealed(true);
            onRevealCards();
          }}
        />
      )}
    </div>
  );
};
