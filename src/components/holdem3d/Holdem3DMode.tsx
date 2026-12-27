import React, { useEffect, useState } from 'react';
import type { ActionKind } from '../../poker/types';
import type { HoldemSnapshot } from '../../games/snapshotTypes';
import { pokerSound } from '../../utils/sound';
import { RoyalMirageTable } from '../holdem25d/RoyalMirageTable';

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
  const [lobby, setLobby] = useState(!snapshot);
  const [joinCode, setJoinCode] = useState('');
  const [holeRevealed, setHoleRevealed] = useState(false);
  const handRef = React.useRef(-1);

  useEffect(() => {
    if (!onKeepAlive) return;
    const id = window.setInterval(() => onKeepAlive(), 5000);
    onKeepAlive();
    return () => window.clearInterval(id);
  }, [onKeepAlive]);

  useEffect(() => {
    if (!snapshot) return;
    setLobby(false);
    if (snapshot.youSeatIndex < 0) onSitDown(0);
    if (snapshot.handNumber !== handRef.current) {
      handRef.current = snapshot.handNumber;
      setHoleRevealed(false);
    }
  }, [snapshot, onSitDown]);

  const join = (start: () => void) => {
    pokerSound.unlock();
    start();
    setLobby(false);
  };

  if (snapshot && !lobby) {
    return (
      <RoyalMirageTable
        snapshot={snapshot}
        muted={muted}
        holeRevealed={holeRevealed}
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
    );
  }

  const blinds = snapshot ? `${snapshot.settings.smallBlind}/${snapshot.settings.bigBlind}` : '50/100';
  const buyin = snapshot ? snapshot.settings.startingChips : 10000;

  return (
    <div className="relative flex h-[100dvh] w-full items-center justify-center overflow-hidden bg-[#120c08] px-4 text-white">
      <button
        type="button"
        data-skip-intro="true"
        onClick={() => undefined}
        className="absolute right-4 top-4 rounded-full border border-white/25 bg-black/40 px-3 py-2 text-sm font-bold"
      >
        건너뛰기
      </button>
      <div className="w-full max-w-md rounded-2xl border border-[#D4AF37]/45 bg-[#120E0A]/92 p-5 shadow-2xl">
        <div className="text-[11px] tracking-[0.22em] text-[#F5E0A3]">ROYAL MIRAGE</div>
        <h1 className="mt-1 text-2xl font-extrabold">2.5D 프리미엄 테이블</h1>
        <p className="mt-1 text-sm text-white/70">로열 미라지 · 텍사스 홀덤</p>
        <dl className="mt-3 grid grid-cols-2 gap-2 text-sm">
          <div className="rounded-lg bg-white/5 px-3 py-2">
            <dt className="text-[11px] text-white/55">블라인드</dt>
            <dd className="font-bold tabular-nums">{blinds}</dd>
          </div>
          <div className="rounded-lg bg-white/5 px-3 py-2">
            <dt className="text-[11px] text-white/55">바이인</dt>
            <dd className="font-bold tabular-nums">{buyin.toLocaleString()} 칩</dd>
          </div>
        </dl>
        <button
          type="button"
          data-join-table3="true"
          disabled={!connected}
          onClick={() => join(() => onQuickPractice())}
          className="mt-4 w-full rounded-xl bg-[#D4AF37] py-3 text-base font-extrabold text-[#09120E] disabled:opacity-50"
        >
          참가하기
        </button>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => join(() => onCreateFriendRoom())}
            className="rounded-lg border border-white/20 bg-white/5 py-2 text-xs font-semibold"
          >
            친구 방 만들기
          </button>
          <div className="flex gap-1">
            <input
              value={joinCode}
              onChange={(event) => setJoinCode(event.target.value.toUpperCase())}
              placeholder="방 코드"
              className="w-full rounded-lg border border-white/15 bg-black/40 px-2 text-xs"
              maxLength={8}
            />
            <button
              type="button"
              onClick={() => {
                if (!joinCode.trim()) return;
                join(() => onJoinRoom(joinCode.trim()));
              }}
              className="whitespace-nowrap rounded-lg border border-[#D4AF37]/40 px-2 text-xs font-bold text-[#F5E0A3]"
            >
              입장
            </button>
          </div>
        </div>
        <p className="mt-2 text-[11px] text-white/50">{nickname || '플레이어'} 님, 테이블에 앉으면 2.5D 프리미엄 테이블이 열립니다.</p>
        <button type="button" onClick={onExitMode} className="mt-3 text-xs font-bold text-white/60">로비로 돌아가기</button>
      </div>
    </div>
  );
};
