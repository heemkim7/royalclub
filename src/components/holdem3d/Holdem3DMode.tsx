import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { ActionKind } from '../../poker/types';
import type { HoldemSnapshot } from '../../games/snapshotTypes';
import { resolveIntroPlayback } from '../../holdem3d/introLogic';
import { Holdem3DWorld, type Holdem3DLabel } from '../../holdem3d/world';
import { pokerSound } from '../../utils/sound';
import { Holdem3DHud } from './Holdem3DHud';

type Stage = 'intro' | 'floor' | 'loading' | 'sitting' | 'playing';

interface Holdem3DModeProps {
  snapshot: HoldemSnapshot | null;
  nickname: string;
  muted: boolean;
  connected: boolean;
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
  const [videoOk, setVideoOk] = useState(false);
  const [loadLabel, setLoadLabel] = useState('로열 미라지에 도착하는 중');
  const [loadRatio, setLoadRatio] = useState(0);
  const [labels, setLabels] = useState<Holdem3DLabel[]>([]);
  const [fps, setFps] = useState(0);
  const [holeRevealed, setHoleRevealed] = useState(false);
  const [joinCode, setJoinCode] = useState('');
  const [portraitHint, setPortraitHint] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const worldRef = useRef<Holdem3DWorld | null>(null);
  const lastHandRef = useRef<number>(-1);
  const lastActionKeyRef = useRef<string>('');

  useEffect(() => {
    let cancelled = false;
    fetch('/3d/video/intro.mp4', { method: 'HEAD' })
      .then((res) => {
        const type = res.headers.get('content-type') || '';
        if (!cancelled) setVideoOk(res.ok && type.includes('video'));
      })
      .catch(() => {
        if (!cancelled) setVideoOk(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const update = () => setPortraitHint(window.innerHeight > window.innerWidth);
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);

  const intro = resolveIntroPlayback({
    videoAvailable: videoOk,
    reducedMotion: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false,
  });

  useEffect(() => {
    if (snapshot && (stage === 'intro' || stage === 'floor')) {
      setStage('loading');
    }
  }, [snapshot, stage]);

  useEffect(() => {
    if (stage !== 'intro') return;
    if (intro.kind === 'video') return;
    const t = window.setTimeout(() => setStage('floor'), intro.kind === 'still-push' ? intro.pushMs : 900);
    return () => window.clearTimeout(t);
  }, [stage, intro.kind, intro.pushMs]);

  const beginLoad = useCallback(() => {
    setStage('loading');
  }, []);

  const canvasActive = stage === 'loading' || stage === 'sitting' || stage === 'playing';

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
    });
    worldRef.current = world;
    const onReveal = () => setHoleRevealed(true);
    canvas.addEventListener('holdem3d-reveal', onReveal);
    const onResize = () => world.resize();
    window.addEventListener('resize', onResize);
    void world.load().then(() => {
      world.startSitDown();
      setStage('sitting');
      window.setTimeout(() => setStage('playing'), 1600);
    });
    return () => {
      canvas.removeEventListener('holdem3d-reveal', onReveal);
      window.removeEventListener('resize', onResize);
      world.dispose();
      worldRef.current = null;
    };
  }, [canvasActive]);

  useEffect(() => {
    if (!snapshot) return;
    if (snapshot.youSeatIndex < 0) onSitDown(0);
    if (snapshot.handNumber !== lastHandRef.current) {
      lastHandRef.current = snapshot.handNumber;
      setHoleRevealed(false);
    }
    worldRef.current?.setSnapshot(snapshot, holeRevealed);
    worldRef.current?.setHoleRevealed(holeRevealed);

    snapshot.seats.forEach((seat) => {
      if (!seat?.lastAction) return;
      const key = `${snapshot.handNumber}:${seat.playerId}:${seat.lastAction}:${seat.lastActionAmount}`;
      if (lastActionKeyRef.current === key) return;
      lastActionKeyRef.current = key;
      pokerSound.playBettingAction(seat.lastAction, seat.lastActionAmount >= snapshot.settings.bigBlind * 4);
    });
  }, [snapshot, holeRevealed, onSitDown]);

  const skipIntro = () => setStage('floor');

  const handleJoinPractice = () => {
    pokerSound.unlock();
    onQuickPractice();
    beginLoad();
  };

  if (stage === 'intro') {
    return (
      <div className="holdem3d-root relative h-[100dvh] w-full overflow-hidden bg-black font-[Pretendard,sans-serif] text-white">
        {intro.kind === 'video' ? (
          <video
            className="h-full w-full object-cover"
            src={intro.src}
            autoPlay
            playsInline
            onEnded={() => setStage('floor')}
            onError={() => {
              setVideoOk(false);
            }}
          />
        ) : (
          <img
            src={intro.src}
            alt="로열 미라지 카지노 플로어"
            className={`h-full w-full object-cover ${intro.kind === 'still-push' ? 'holdem3d-push' : ''}`}
          />
        )}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-black/30" />
        <div className="absolute left-5 top-6">
          <div className="text-xs tracking-[0.28em] text-[#F5E0A3]">ROYAL MIRAGE</div>
          <div className="text-2xl font-bold">로열 미라지</div>
          <div className="mt-1 text-sm text-white/75">라스베이거스 스트립 · 카지노 플로어</div>
        </div>
        <button
          type="button"
          data-skip-intro="true"
          onClick={skipIntro}
          className="absolute bottom-6 right-5 rounded-full border border-white/30 bg-black/45 px-4 py-2 text-sm font-semibold"
        >
          인트로 건너뛰기
        </button>
      </div>
    );
  }

  if (stage === 'floor') {
    const players = snapshot ? snapshot.seats.filter(Boolean).length : 6;
    const blinds = snapshot
      ? `${snapshot.settings.smallBlind}/${snapshot.settings.bigBlind}`
      : '50/100';
    const buyin = snapshot ? snapshot.settings.startingChips : 10000;
    return (
      <div className="holdem3d-root relative h-[100dvh] w-full overflow-hidden bg-black font-[Pretendard,sans-serif] text-white">
        <img
          src="/3d/stills/floor_join_table3_1080p.webp"
          alt="로열 미라지 카지노 플로어 테이블 3"
          className="h-full w-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-black/35" />
        <button
          type="button"
          onClick={onExitMode}
          className="absolute left-4 top-4 rounded-lg border border-white/20 bg-black/45 px-3 py-1.5 text-xs font-bold"
        >
          로비
        </button>
        <div className="absolute inset-x-0 bottom-0 flex justify-center p-4 sm:p-8">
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
              disabled={!connected}
              onClick={handleJoinPractice}
              className="mt-4 w-full rounded-xl bg-[#D4AF37] py-3 text-base font-extrabold text-[#09120E] disabled:opacity-50"
            >
              참가하기
            </button>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  onCreateFriendRoom();
                  beginLoad();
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
                    onJoinRoom(joinCode.trim());
                    beginLoad();
                  }}
                  className="rounded-lg border border-[#D4AF37]/40 px-2 text-xs font-bold text-[#F5E0A3]"
                >
                  입장
                </button>
              </div>
            </div>
            <p className="mt-2 text-[11px] text-white/50">{nickname || '플레이어'} 님, 좌석에 앉으면 1인칭 시점으로 전환됩니다.</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="holdem3d-root relative h-[100dvh] w-full overflow-hidden bg-black font-[Pretendard,sans-serif]">
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full touch-none" />
      {(stage === 'loading' || !snapshot) && (
        <div className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-black/55 text-white">
          <div className="text-sm font-semibold text-[#F5E0A3]">{loadLabel}</div>
          <div className="mt-3 h-1.5 w-48 overflow-hidden rounded-full bg-white/15">
            <div className="h-full bg-[#D4AF37]" style={{ width: `${Math.round(loadRatio * 100)}%` }} />
          </div>
        </div>
      )}
      {portraitHint && stage === 'playing' && (
        <div className="pointer-events-none absolute bottom-[7.5rem] left-1/2 z-20 -translate-x-1/2 rounded-full bg-black/55 px-3 py-1 text-[11px] text-[#F5E0A3]">
          가로 화면을 권장합니다 · 좌우로 밀어 시야를 돌리세요
        </div>
      )}
      {snapshot && (stage === 'playing' || stage === 'sitting') && (
        <Holdem3DHud
          snapshot={snapshot}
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
          onRevealCards={onRevealCards}
        />
      )}
    </div>
  );
};
