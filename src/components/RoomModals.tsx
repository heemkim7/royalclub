import React, { useEffect, useState } from 'react';
import { Check, Copy, Volume2, VolumeX, X } from 'lucide-react';
import { getGameMeta } from '../games/registry';
import type { GameType } from '../games/registry';
import type { CreateRoomPayload } from '../games/snapshotTypes';
import type { Card } from '../poker/types';
import { AudioVolumePanel } from './AudioControls';
import { PlayingCard } from './PlayingCard';

interface CreateRoomModalProps {
  open: boolean;
  gameType: GameType;
  onClose: () => void;
  onSubmit: (gameType: GameType, settings: CreateRoomPayload['settings'], initialBots: number) => void;
}

const BLIND_PRESETS = [
  { label: '50 / 100', sb: 50, bb: 100 },
  { label: '100 / 200', sb: 100, bb: 200 },
  { label: '500 / 1,000', sb: 500, bb: 1000 },
];

const ANTE_PRESETS = [100, 300, 500];
const STACK_PRESETS = [5000, 10000, 20000, 50000];
const TIMEOUT_PRESETS = [
  { label: '15초', value: 15 },
  { label: '25초', value: 25 },
  { label: '45초', value: 45 },
  { label: '무제한', value: 0 },
];

export const CreateRoomModal: React.FC<CreateRoomModalProps> = ({
  open,
  gameType,
  onClose,
  onSubmit,
}) => {
  const meta = getGameMeta(gameType);
  const [roomName, setRoomName] = useState(`우리끼리 ${meta.titleKo}`);
  const [maxSeats, setMaxSeats] = useState<number>(meta.defaultSeats);
  const [smallBlind, setSmallBlind] = useState<number>(50);
  const [bigBlind, setBigBlind] = useState<number>(100);
  const [ante, setAnte] = useState<number>(meta.defaultAnteOrBB);
  const [startingChips, setStartingChips] = useState<number>(meta.defaultStartingChips);
  const [turnTimeoutSec, setTurnTimeoutSec] = useState(25);
  const [autoBlindUp, setAutoBlindUp] = useState(false);
  const [gostopEnableBomb, setGostopEnableBomb] = useState(false);
  const [gostopEnableChongtong, setGostopEnableChongtong] = useState(false);
  const [gostopEnableGobak, setGostopEnableGobak] = useState(false);
  const [gostopEnableNagariCarryover, setGostopEnableNagariCarryover] = useState(false);
  const [liarsAllowSpotOn, setLiarsAllowSpotOn] = useState(false);
  const [liarsHalfRuleForOnes, setLiarsHalfRuleForOnes] = useState(false);
  const [skullKingShortMode, setSkullKingShortMode] = useState(false);
  const [catchMindDrawTimeSec, setCatchMindDrawTimeSec] = useState(75);
  const [catchMindLapCount, setCatchMindLapCount] = useState<1 | 2>(1);
  const [catchMindAllowMultiple, setCatchMindAllowMultiple] = useState(false);
  const [initialBots, setInitialBots] = useState(0);

  useEffect(() => {
    const m = getGameMeta(gameType);
    setRoomName(`우리끼리 ${m.titleKo}`);
    setMaxSeats(m.defaultSeats);
    setStartingChips(m.defaultStartingChips);
    setSmallBlind(50);
    setBigBlind(100);
    setAnte(m.defaultAnteOrBB);
    setGostopEnableBomb(false);
    setGostopEnableChongtong(false);
    setGostopEnableGobak(false);
    setGostopEnableNagariCarryover(false);
    setLiarsAllowSpotOn(false);
    setLiarsHalfRuleForOnes(false);
    setSkullKingShortMode(false);
    setCatchMindDrawTimeSec(75);
    setCatchMindLapCount(1);
    setCatchMindAllowMultiple(false);
    setInitialBots(0);
  }, [gameType, open]);

  if (!open) return null;

  const seatOptions =
    gameType === 'holdem'
      ? [6, 9]
      : gameType === 'gostop'
        ? [2, 3]
        : gameType === 'bluemarble'
          ? [2, 3, 4]
          : gameType === 'lexio'
            ? [3, 4, 5]
            : gameType === 'blackjack'
              ? [2, 3, 4, 5]
              : gameType === 'onecard'
                ? [2, 4, 6]
                : gameType === 'skull_king' || gameType === 'indian_poker'
                  ? [2, 3, 4, 6]
                  : gameType === 'liar_game' || gameType === 'catch_mind'
                    ? [4, 5, 6, 8]
                    : gameType === 'seotda_2' || gameType === 'liars_dice' || gameType === 'president'
                      ? [4, 5, 6]
                      : [4, 5];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanSB = Math.max(1, Math.min(100000, Math.round(Number(smallBlind) || 50)));
    const cleanBB = Math.max(cleanSB, Math.min(200000, Math.round(Number(bigBlind) || cleanSB * 2)));
    const cleanAnte = Math.max(1, Math.min(100000, Math.round(Number(ante) || 100)));
    const minStack = gameType === 'holdem' ? Math.max(100, cleanBB * 5) : 100;
    const cleanStack = Math.max(minStack, Math.min(10000000, Math.round(Number(startingChips) || meta.defaultStartingChips)));
    onSubmit(
      gameType,
      {
        roomName: roomName.trim() || `우리끼리 ${meta.titleKo}`,
        maxSeats,
        smallBlind: cleanSB,
        bigBlind: cleanBB,
        ante: cleanAnte,
        pointValue: cleanAnte,
        startingChips: cleanStack,
        turnTimeoutSec,
        autoBlindUp,
        gostopEnableBomb,
        gostopEnableChongtong,
        gostopEnableGobak,
        gostopEnableNagariCarryover,
        liarsAllowSpotOn,
        liarsHalfRuleForOnes,
        skullKingShortMode,
        catchMindDrawTimeSec,
        catchMindLapCount,
        catchMindAllowMultiple,
      },
      Math.min(initialBots, maxSeats - 1)
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 short:p-2"
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-room-title"
    >
      <div className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-xl border border-[#D4AF37]/35 bg-[#0D1A14] p-5 sm:p-6 short:p-3.5 text-[#F5F2EB] shadow-2xl">
        <div className="flex items-center justify-between pb-4 border-b border-white/10">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[#D4AF37]">
              {meta.subtitleEn}
            </div>
            <h2 id="create-room-title" className="text-lg font-bold text-white">
              새 {meta.titleKo} 방 만들기
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="rounded-lg p-1.5 text-[#9AA8A0] hover:bg-white/10 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <label htmlFor="room-name-input" className="block text-xs font-medium text-[#A3B1AA] mb-1.5">
              방 이름
            </label>
            <input
              id="room-name-input"
              type="text"
              maxLength={28}
              value={roomName}
              onChange={(e) => setRoomName(e.target.value)}
              className="w-full rounded-lg border border-white/15 bg-[#08120E] px-3.5 py-2.5 text-sm text-white focus:border-[#D4AF37] focus:outline-none"
            />
          </div>

          <div>
            <span className="block text-xs font-medium text-[#A3B1AA] mb-1.5">테이블 정원</span>
            <div
              className={`grid gap-2 ${
                seatOptions.length === 4
                  ? 'grid-cols-2 sm:grid-cols-4'
                  : seatOptions.length === 3
                    ? 'grid-cols-3'
                    : 'grid-cols-2'
              }`}
            >
              {seatOptions.map((count) => (
                <button
                  key={count}
                  type="button"
                  onClick={() => setMaxSeats(count)}
                  className={`rounded-lg py-2 text-sm font-semibold border transition-colors ${
                    maxSeats === count
                      ? 'border-[#D4AF37] bg-[#D4AF37]/20 text-[#F5E0A3]'
                      : 'border-white/10 bg-[#08120E] text-[#9AA8A0] hover:text-white'
                  }`}
                >
                  {gameType === 'gostop'
                    ? count === 2
                      ? '2인 맞고'
                      : '3인 고스톱'
                    : `${count}인 테이블`}
                </button>
              ))}
            </div>
          </div>

          {gameType === 'holdem' ? (
            <div className="space-y-2">
              <span className="block text-xs font-medium text-[#A3B1AA]">블라인드 직접 설정 (SB / BB)</span>
              <div className="grid grid-cols-2 gap-2">
                <label className="block">
                  <span className="block text-[10px] text-[#8D9C94] mb-0.5">스몰 블라인드 (SB)</span>
                  <input
                    type="number"
                    min={1}
                    max={100000}
                    value={smallBlind}
                    onChange={(e) => {
                      const val = Math.max(1, Number(e.target.value) || 0);
                      setSmallBlind(val);
                      if (bigBlind < val) setBigBlind(val * 2);
                    }}
                    className="w-full rounded-lg border border-white/15 bg-[#08120E] px-3 py-2 text-xs font-mono-num font-bold text-[#F5E0A3] focus:border-[#D4AF37] focus:outline-none"
                  />
                </label>
                <label className="block">
                  <span className="block text-[10px] text-[#8D9C94] mb-0.5">빅 블라인드 (BB)</span>
                  <input
                    type="number"
                    min={smallBlind}
                    max={200000}
                    value={bigBlind}
                    onChange={(e) => setBigBlind(Math.max(1, Number(e.target.value) || 0))}
                    className="w-full rounded-lg border border-white/15 bg-[#08120E] px-3 py-2 text-xs font-mono-num font-bold text-[#F5E0A3] focus:border-[#D4AF37] focus:outline-none"
                  />
                </label>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {BLIND_PRESETS.map((b) => {
                  const active = smallBlind === b.sb && bigBlind === b.bb;
                  return (
                    <button
                      key={b.label}
                      type="button"
                      onClick={() => {
                        setSmallBlind(b.sb);
                        setBigBlind(b.bb);
                      }}
                      className={`rounded-lg py-1.5 text-[11px] font-mono-num font-semibold border transition-colors ${
                        active
                          ? 'border-[#D4AF37] bg-[#D4AF37]/20 text-[#F5E0A3]'
                          : 'border-white/10 bg-[#08120E] text-[#9AA8A0] hover:text-white'
                      }`}
                    >
                      {b.label}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              <span className="block text-xs font-medium text-[#A3B1AA]">
                {gameType === 'gostop' ? '점당 금액 직접 설정 (칩)' : '1회 기본 베팅(앤티) 직접 설정'}
              </span>
              <input
                type="number"
                min={1}
                max={100000}
                value={ante}
                onChange={(e) => setAnte(Math.max(1, Number(e.target.value) || 0))}
                className="w-full rounded-lg border border-white/15 bg-[#08120E] px-3 py-2 text-sm font-mono-num font-bold text-[#F5E0A3] focus:border-[#D4AF37] focus:outline-none"
              />
              <div className="grid grid-cols-4 gap-1.5">
                {[...ANTE_PRESETS, 1000].map((val) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setAnte(val)}
                    className={`rounded-lg py-1.5 text-[11px] font-mono-num font-semibold border transition-colors ${
                      ante === val
                        ? 'border-[#D4AF37] bg-[#D4AF37]/20 text-[#F5E0A3]'
                        : 'border-white/10 bg-[#08120E] text-[#9AA8A0] hover:text-white'
                    }`}
                  >
                    {val.toLocaleString()}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-[#A3B1AA]">시작 자본금 (각자 보유 칩)</span>
              <span className="text-[11px] font-mono-num text-[#D4AF37]">
                {startingChips.toLocaleString()} 칩
              </span>
            </div>
            <input
              type="number"
              min={100}
              max={10000000}
              step={100}
              value={startingChips}
              onChange={(e) => setStartingChips(Math.max(100, Number(e.target.value) || 0))}
              className="w-full rounded-lg border border-white/15 bg-[#08120E] px-3 py-2 text-sm font-mono-num font-bold text-[#F5E0A3] focus:border-[#D4AF37] focus:outline-none"
            />
            <div className="grid grid-cols-4 gap-1.5">
              {STACK_PRESETS.map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => setStartingChips(amt)}
                  className={`rounded-lg py-1.5 text-[11px] font-mono-num font-semibold border transition-colors ${
                    startingChips === amt
                      ? 'border-[#D4AF37] bg-[#D4AF37]/20 text-[#F5E0A3]'
                      : 'border-white/10 bg-[#08120E] text-[#9AA8A0] hover:text-white'
                  }`}
                >
                  {amt.toLocaleString()}
                </button>
              ))}
            </div>
            <p className="text-[10px] text-[#8D9C94]">
              현재 설정: 인당 <strong className="text-[#D4AF37]">{startingChips.toLocaleString()}</strong> 칩 · 기본 베팅{' '}
              <strong className="text-white">
                {gameType === 'holdem' ? `${smallBlind.toLocaleString()}/${bigBlind.toLocaleString()}` : ante.toLocaleString()}
              </strong>
            </p>
          </div>

          {gameType !== 'gostop' && (
            <div>
              <span className="block text-xs font-medium text-[#A3B1AA] mb-1.5">턴 제한 시간</span>
              <div className="grid grid-cols-4 gap-2">
                {TIMEOUT_PRESETS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setTurnTimeoutSec(opt.value)}
                    className={`rounded-lg py-2 text-xs font-semibold border transition-colors ${
                      turnTimeoutSec === opt.value
                        ? 'border-[#D4AF37] bg-[#D4AF37]/20 text-[#F5E0A3]'
                        : 'border-white/10 bg-[#08120E] text-[#9AA8A0] hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div>
            <span className="block text-xs font-medium text-[#A3B1AA] mb-1.5">
              함께 시작할 AI 봇 (방 안에서 추가/제거 가능)
            </span>
            <div className="grid grid-cols-3 gap-2">
              {[
                { label: '친구끼리만 (0명)', value: 0 },
                { label: 'AI 1명', value: 1 },
                { label: `빈자리 채우기 (${maxSeats - 1}명)`, value: maxSeats - 1 },
              ].map((opt) => (
                <button
                  key={opt.label}
                  type="button"
                  onClick={() => setInitialBots(opt.value)}
                  className={`rounded-lg py-2 text-xs font-semibold border transition-colors ${
                    initialBots === opt.value
                      ? 'border-[#D4AF37] bg-[#D4AF37]/20 text-[#F5E0A3]'
                      : 'border-white/10 bg-[#08120E] text-[#9AA8A0] hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {gameType === 'holdem' && (
            <label className="flex items-center justify-between rounded-lg border border-white/10 bg-[#08120E] px-3.5 py-2.5 text-sm cursor-pointer">
              <span className="text-[#D4DDD8]">10핸드마다 블라인드 2배 상승</span>
              <input
                type="checkbox"
                checked={autoBlindUp}
                onChange={(e) => setAutoBlindUp(e.target.checked)}
                className="h-4 w-4 accent-[#D4AF37]"
              />
            </label>
          )}

          {gameType === 'gostop' && (
            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-[#A3B1AA]">선택 규칙 (ON/OFF)</span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {[
                  {
                    id: 'gostop-bomb',
                    label: '폭탄 (같은 월 3장+바닥 1장)',
                    checked: gostopEnableBomb,
                    onChange: setGostopEnableBomb,
                  },
                  {
                    id: 'gostop-chongtong',
                    label: '총통 (같은 월 4장 즉시 10점)',
                    checked: gostopEnableChongtong,
                    onChange: setGostopEnableChongtong,
                  },
                  {
                    id: 'gostop-gobak',
                    label: '고박 (고 선언자 독박·2배)',
                    checked: gostopEnableGobak,
                    onChange: setGostopEnableGobak,
                  },
                  {
                    id: 'gostop-nagari',
                    label: '나가리 다음 판 2배 이월',
                    checked: gostopEnableNagariCarryover,
                    onChange: setGostopEnableNagariCarryover,
                  },
                ].map((opt) => (
                  <label
                    key={opt.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-[#08120E] px-3 py-2 text-xs cursor-pointer"
                  >
                    <span className="text-[#D4DDD8]">{opt.label}</span>
                    <input
                      type="checkbox"
                      checked={opt.checked}
                      onChange={(e) => opt.onChange(e.target.checked)}
                      className="h-4 w-4 shrink-0 accent-[#D4AF37]"
                    />
                  </label>
                ))}
              </div>
            </div>
          )}

          {gameType === 'liars_dice' && (
            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-[#A3B1AA]">선택 규칙 (ON/OFF)</span>
              <div className="space-y-1.5">
                <label className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-[#08120E] px-3.5 py-2.5 text-xs sm:text-sm cursor-pointer">
                  <span className="text-[#D4DDD8]">스팟온 / 딱! 선언 (정확히 맞으면 타인 -1)</span>
                  <input
                    type="checkbox"
                    checked={liarsAllowSpotOn}
                    onChange={(e) => setLiarsAllowSpotOn(e.target.checked)}
                    className="h-4 w-4 shrink-0 accent-[#D4AF37]"
                  />
                </label>
                <label className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-[#08120E] px-3.5 py-2.5 text-xs sm:text-sm cursor-pointer">
                  <span className="text-[#D4DDD8]">★1(조커) 전환 시 수량 절반 (복귀 2배+1)</span>
                  <input
                    type="checkbox"
                    checked={liarsHalfRuleForOnes}
                    onChange={(e) => setLiarsHalfRuleForOnes(e.target.checked)}
                    className="h-4 w-4 shrink-0 accent-[#D4AF37]"
                  />
                </label>
              </div>
            </div>
          )}

          {gameType === 'skull_king' && (
            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-[#A3B1AA]">라운드 모드 선택</span>
              <label className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-[#08120E] px-3.5 py-2.5 text-xs sm:text-sm cursor-pointer">
                <span className="text-[#D4DDD8]">5라운드 단축 모드 (기본 10라운드)</span>
                <input
                  type="checkbox"
                  checked={skullKingShortMode}
                  onChange={(e) => setSkullKingShortMode(e.target.checked)}
                  className="h-4 w-4 shrink-0 accent-[#D4AF37]"
                />
              </label>
            </div>
          )}

          {gameType === 'catch_mind' && (
            <div className="space-y-2">
              <span className="block text-xs font-medium text-[#A3B1AA]">캐치마인드 설정</span>
              <div className="grid grid-cols-2 gap-2">
                <label className="text-xs text-[#D4DDD8]">
                  그리기 시간
                  <select
                    value={catchMindDrawTimeSec}
                    onChange={(e) => setCatchMindDrawTimeSec(Number(e.target.value))}
                    className="mt-1 w-full rounded-lg border border-white/10 bg-[#08120E] px-2.5 py-2 text-xs text-white"
                  >
                    <option value={60}>60초</option>
                    <option value={75}>75초</option>
                    <option value={90}>90초</option>
                  </select>
                </label>
                <label className="text-xs text-[#D4DDD8]">
                  바퀴 수
                  <select
                    value={catchMindLapCount}
                    onChange={(e) => setCatchMindLapCount(Number(e.target.value) === 2 ? 2 : 1)}
                    className="mt-1 w-full rounded-lg border border-white/10 bg-[#08120E] px-2.5 py-2 text-xs text-white"
                  >
                    <option value={1}>1바퀴</option>
                    <option value={2}>2바퀴</option>
                  </select>
                </label>
              </div>
              <label className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-[#08120E] px-3.5 py-2 text-xs sm:text-sm cursor-pointer">
                <span className="text-[#D4DDD8]">남은 시간 동안 추가 정답 허용</span>
                <input
                  type="checkbox"
                  checked={catchMindAllowMultiple}
                  onChange={(e) => setCatchMindAllowMultiple(e.target.checked)}
                  className="h-4 w-4 shrink-0 accent-[#F472B6]"
                />
              </label>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-white/15 px-4 py-2.5 text-sm font-medium text-[#C4CEC8] hover:bg-white/5"
            >
              취소
            </button>
            <button
              type="submit"
              className="rounded-lg bg-[#D4AF37] px-5 py-2.5 text-sm font-bold text-[#09120E] hover:bg-[#E2BE4C]"
            >
              테이블 생성
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

interface JoinRoomModalProps {
  open: boolean;
  initialCode?: string;
  onClose: () => void;
  onSubmit: (roomId: string) => void;
}

export const JoinRoomModal: React.FC<JoinRoomModalProps> = ({ open, initialCode = '', onClose, onSubmit }) => {
  const [code, setCode] = useState(initialCode);
  const [preview, setPreview] = useState<{
    gameTitleKo: string;
    roomName: string;
    players: number;
    maxSeats: number;
    stakeLabel: string;
  } | null>(null);
  const [lookupError, setLookupError] = useState<string | null>(null);

  useEffect(() => {
    if (initialCode) setCode(initialCode);
  }, [initialCode]);

  useEffect(() => {
    const clean = code.trim().toUpperCase();
    if (clean.length < 4) {
      setPreview(null);
      setLookupError(null);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/rooms/${encodeURIComponent(clean)}`);
        if (cancelled) return;
        if (!res.ok) {
          setPreview(null);
          setLookupError(clean.length === 6 ? '해당 방 코드를 찾을 수 없습니다.' : null);
          return;
        }
        const data = await res.json();
        setPreview(data);
        setLookupError(null);
      } catch {
        if (!cancelled) setLookupError(null);
      }
    }, 220);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [code]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = code.trim().toUpperCase();
    if (!clean) {
      setLookupError('방 코드를 입력하세요.');
      return;
    }
    onSubmit(clean);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 short:p-2"
      role="dialog"
      aria-modal="true"
      aria-labelledby="join-room-title"
    >
      <div className="max-h-[90dvh] w-full max-w-sm overflow-y-auto rounded-xl border border-[#D4AF37]/30 bg-[#0D1A14] p-5 sm:p-6 short:p-3.5 text-[#F5F2EB] shadow-2xl">
        <div className="flex items-center justify-between pb-4 border-b border-white/10">
          <h2 id="join-room-title" className="text-lg font-bold text-[#F5E0A3]">
            방 코드로 입장
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="rounded-lg p-1.5 text-[#9AA8A0] hover:bg-white/10 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label htmlFor="join-code-input" className="block text-xs font-medium text-[#A3B1AA] mb-1.5">
              6자리 방 코드
            </label>
            <input
              id="join-code-input"
              type="text"
              maxLength={8}
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="예: K7M9P2"
              className="w-full rounded-lg border border-white/15 bg-[#08120E] px-4 py-3 text-center font-mono-num text-xl font-bold tracking-[0.25em] text-[#F5E0A3] uppercase focus:border-[#D4AF37] focus:outline-none"
            />
          </div>

          {preview && (
            <div className="rounded-lg border border-emerald-500/30 bg-emerald-950/30 px-3.5 py-2.5 text-xs text-emerald-200">
              <div className="text-[11px] font-bold text-[#F5E0A3]">{preview.gameTitleKo}</div>
              <div className="font-semibold text-sm text-white">{preview.roomName}</div>
              <div className="mt-1 text-emerald-300/90 tabular-nums">
                인원 {preview.players}/{preview.maxSeats} · {preview.stakeLabel}
              </div>
            </div>
          )}

          {lookupError && (
            <p className="text-xs text-rose-400" role="alert">
              {lookupError}
            </p>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-white/15 px-4 py-2.5 text-sm font-medium text-[#C4CEC8] hover:bg-white/5"
            >
              취소
            </button>
            <button
              type="submit"
              className="rounded-lg bg-[#D4AF37] px-5 py-2.5 text-sm font-bold text-[#09120E] hover:bg-[#E2BE4C]"
            >
              입장하기
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

interface HandRankingsModalProps {
  open: boolean;
  gameType: GameType;
  onClose: () => void;
  fourColor: boolean;
}

const HAND_GUIDE: { name: string; desc: string; cards: Card[] }[] = [
  {
    name: '1. 로열 플러시',
    desc: '같은 무늬 A-K-Q-J-10',
    cards: [
      { rank: 14, suit: 's' },
      { rank: 13, suit: 's' },
      { rank: 12, suit: 's' },
      { rank: 11, suit: 's' },
      { rank: 10, suit: 's' },
    ],
  },
  {
    name: '2. 스트레이트 플러시',
    desc: '같은 무늬 연속 5장',
    cards: [
      { rank: 9, suit: 'h' },
      { rank: 8, suit: 'h' },
      { rank: 7, suit: 'h' },
      { rank: 6, suit: 'h' },
      { rank: 5, suit: 'h' },
    ],
  },
  {
    name: '3. 포카드',
    desc: '같은 숫자 4장',
    cards: [
      { rank: 14, suit: 's' },
      { rank: 14, suit: 'h' },
      { rank: 14, suit: 'd' },
      { rank: 14, suit: 'c' },
      { rank: 13, suit: 's' },
    ],
  },
  {
    name: '4. 풀하우스',
    desc: '트리플 + 원페어',
    cards: [
      { rank: 13, suit: 's' },
      { rank: 13, suit: 'h' },
      { rank: 13, suit: 'd' },
      { rank: 10, suit: 's' },
      { rank: 10, suit: 'c' },
    ],
  },
  {
    name: '5. 플러시',
    desc: '같은 무늬 5장',
    cards: [
      { rank: 14, suit: 'd' },
      { rank: 11, suit: 'd' },
      { rank: 8, suit: 'd' },
      { rank: 5, suit: 'd' },
      { rank: 3, suit: 'd' },
    ],
  },
  {
    name: '6. 스트레이트',
    desc: '무늬 무관 연속 5장 (A-2-3-4-5 포함)',
    cards: [
      { rank: 10, suit: 's' },
      { rank: 9, suit: 'h' },
      { rank: 8, suit: 'd' },
      { rank: 7, suit: 'c' },
      { rank: 6, suit: 's' },
    ],
  },
  {
    name: '7. 트리플 · 8. 투페어 · 9. 원페어 · 10. 하이카드',
    desc: '같은 숫자 3장 / 페어 2쌍 / 페어 1쌍 / 높은 카드 순',
    cards: [
      { rank: 12, suit: 's' },
      { rank: 12, suit: 'h' },
      { rank: 12, suit: 'c' },
      { rank: 9, suit: 'd' },
      { rank: 4, suit: 's' },
    ],
  },
];

const SEOTDA_GUIDE = [
  { name: '38광땡', desc: '3광 + 8광 (최강 무적패)', tier: '최상' },
  { name: '18광땡 / 13광땡', desc: '1광+8광 또는 1광+3광 (암행어사에 패배)', tier: '광땡' },
  { name: '장땡 ~ 삥땡', desc: '10땡 > 9땡 > ... > 1땡 (1~9땡은 땡잡이에 패배)', tier: '땡' },
  { name: '알리 / 독사 / 구삥 / 장삥 / 장사 / 세륙', desc: '1·2 > 1·4 > 1·9 > 1·10 > 4·10 > 4·6', tier: '중간' },
  { name: '갑오 (9끗) ~ 망통 (0끗)', desc: '두 패의 월 합산 일의 자리 (9가 가장 높음)', tier: '끗' },
  { name: '암행어사 (4열+7열) / 땡잡이 (3광+7띠)', desc: '특수 저격 패: 각각 13/18광땡, 1~9땡 제압', tier: '특수' },
  { name: '멍텅구리 구사 (4열+9열) / 일반 구사 (4+9)', desc: '조건 충족 시 패 재분배 재경기!', tier: '재경기' },
];

const GOSTOP_GUIDE = [
  { name: '광 점수', desc: '오광 15점 · 사광 4점 · 삼광 3점 (비광 포함 시 2점)', pts: '2~15점' },
  { name: '고도리 / 열끗', desc: '2·4·8월 새 3장 고도리 5점 · 열끗 5장부터 1점씩', pts: '+5점' },
  { name: '홍단 / 청단 / 초단', desc: '각 3장 완성 시 각 3점 · 띠 5장부터 1점씩', pts: '+3점' },
  { name: '피 & 9월 국화 열끗', desc: '피 10장부터 1점씩 (쌍피=2장) · 9월 열끗 자동 최적 계산', pts: '1점~' },
  { name: '특수 액션 (피 뺏기)', desc: '쪽 · 따닥 · 싹쓸이 · 뻑먹기 · 판쓸이 시 상대 피 +1장', pts: '+1피' },
  { name: '배수 & 박', desc: '3고 이상 ×2^(고-2), 흔들기/폭탄 ×2, 멍따 ×2, 광박 ×2, 피박 ×2', pts: '×배수' },
];

const LIARS_GUIDE = [
  { name: '기본 진행', desc: '각자 컵 속 주사위 5개를 몰래 확인한 뒤 전체 주사위 합산 개수를 추측해 선언합니다.', tag: '눈치게임' },
  { name: '배팅 올리기 규칙', desc: '이전 사람보다 개수를 높이거나, 같은 개수에서 눈금(1→6)을 높여야 합니다.', tag: '선언' },
  { name: '★1 (일) 조커 규칙', desc: '눈금 1은 2~6 선언 시 만능 조커로 함께 합산됩니다. (1 자체 선언 시 제외)', tag: '와일드' },
  { name: '거짓말! 도전', desc: '선언이 과장됐다면 "거짓말!" 선언! 전체 공개 후 부족하면 선언자, 충분하면 도전자 주사위 -1개.', tag: '적발' },
];

const YACHT_GUIDE = [
  { name: '3회 굴리기 & 고정(HOLD)', desc: '매 턴 주사위 5개를 굴리고 원하는 주사위를 클릭해 고정한 뒤 최대 2번 더 굴립니다.', tag: '턴 진행' },
  { name: '상단 보너스 +35점', desc: '에이스(1)~식스(6) 합계가 63점 이상이면 보너스 35점을 즉시 획득합니다.', tag: '+35점' },
  { name: '스몰 / 라지 스트레이트', desc: '연속 숫자 4개 완성 시 15점 · 연속 숫자 5개 완성 시 30점!', tag: '15/30점' },
  { name: '포카드 · 풀하우스 · 야추', desc: '포카드/풀하우스는 주사위 총합 점수, 5개 모두 같은 숫자 야추는 50점!', tag: '50점' },
];

const PRESIDENT_GUIDE = [
  { name: '카드 서열 (약→강)', desc: '3 < 4 < 5 < 6 < 7 < 8 < 9 < 10 < J < Q < K < A < 2 < 조커(최강)', tag: '서열' },
  { name: '장수 맞추기 & 조커', desc: '선 플레이어가 낸 장수(1~4장)와 똑같은 장수의 더 높은 숫자를 내야 합니다. 조커는 만능 결합!', tag: '조합' },
  { name: '포카드 혁명!', desc: '같은 숫자 4장을 한 번에 내면 혁명 발동! 카드 강약이 즉시 역전됩니다 (3 최강 · 2 최약).', tag: '혁명' },
  { name: '계급 & 세금 조공', desc: '먼저 털수록 대통령·부통령·평민·빈민·꼴찌 확정! 다음 판 시작 시 꼴찌 최고 패 2장이 대통령에게 바쳐집니다.', tag: '계급전' },
];

const LEXIO_GUIDE = [
  { name: '인원별 타일 구성', desc: '3인 1~9(36장) · 4인 1~13(52장) · 5인 1~15(60장)으로 자동 조정됩니다.', tag: '자동조정' },
  { name: '문양 & 숫자 서열', desc: '문양: 구름(파랑) < 별(노랑) < 달(초록) < 해(빨강) · 숫자: 3 < … < 15 < 1 < 2(최강)', tag: '서열' },
  { name: '1라운드 시작 & 족보', desc: '첫 라운드는 구름 3 보유자가 선! 싱글·페어·트리플·5장 족보(스트레이트~스티플)를 같은 장수로 대결합니다.', tag: '규칙' },
  { name: '스트레이트 특수 서열', desc: '1-2-3-4-5(최강) > 2-3-4-5-6(2위) > 끝자리-1 순환 > 일반 연속 5장 순입니다.', tag: '특수' },
  { name: '남은 2 타일 ×2 벌점 정산', desc: '라운드 종료 시 타일이 많은 사람이 적은 사람에게 차액을 지불하며, 남은 2 1장당 벌점이 2배가 됩니다!', tag: '정산' },
];

const BLACKJACK_GUIDE = [
  { name: '목표 점수 21', desc: '딜러보다 21에 가까운 합계를 만들면 승리! 21을 넘으면 즉시 버스트(패배)합니다.', tag: '기본' },
  { name: '블랙잭 3:2 보너스', desc: '처음 받은 2장이 에이스(A) + 10/J/Q/K이면 블랙잭! 베팅의 1.5배 이익을 얻습니다.', tag: '3:2' },
  { name: '더블 다운 & 스플릿', desc: '첫 2장에서 배팅 2배(더블) 후 1장만 받거나, 같은 숫자 2장을 2개의 핸드로 나눌 수 있습니다.', tag: '전략' },
];

const ONECARD_GUIDE = [
  { name: '같은 무늬 또는 같은 숫자', desc: '바닥 카드와 무늬 또는 숫자가 같으면 낼 수 있습니다. 조커는 언제든 발동 가능!', tag: '기본' },
  { name: '공격 누적 & 방패', desc: '2(+2) < A(+3) < 흑조커(+5) < 컬러조커(+7)로 누적 반격! 같은 무늬 3은 +2를, ♠A는 흑백조커를 막습니다.', tag: '공격/방어' },
  { name: '특수 카드 & 원카드 선언', desc: '7(무늬 바꾸기), J(점프), Q(방향 반대), K(한 번 더)! 1장 남을 땐 반드시 "원카드!"를 외치세요.', tag: '특수' },
];

const LIAR_GAME_GUIDE = [
  { name: '비밀 제시어 확인', desc: '시민은 모두 같은 제시어를 보지만, 라이어 1명은 주제만 알고 제시어를 모릅니다.', tag: '1단계' },
  { name: '힌트 & 라이어 지목 투표', desc: '차례대로 한 줄 힌트를 말한 뒤, 가장 수상한 1명을 투표로 지목합니다.', tag: '2~3단계' },
  { name: '라이어 최후의 반격', desc: '지목당했더라도 라이어가 실제 제시어를 맞히면 단독 역전승을 거둡니다!', tag: '대역전' },
];

const BLUEMARBLE_GUIDE = [
  { name: '주사위 더블 & 월급', desc: '두 주사위 눈금이 같으면 1번 더! 3연속 더블이면 무인도로 이동하며 출발지를 지날 때마다 월급을 받습니다.', tag: '이동' },
  { name: '도시 매입 & 랜드마크 증축', desc: '빈 도시에 땅→별장→빌딩→호텔 순으로 건설해 통행료를 높이고, 올림픽 칸으로 2배 보너스를 노리세요.', tag: '건설' },
  { name: '황금열쇠 & 우주여행', desc: '다양한 행운/위기 변수 카드와 원하는 도시로 즉시 이동하는 우주여행으로 역전을 노립니다.', tag: '변수' },
];

const SKULL_KING_GUIDE = [
  { name: '비공개 승수 예측', desc: '매 라운드(1~10라운드) 시작 시 내가 이길 트릭 수(0~라운드 수)를 비공개로 선택합니다.', tag: '1단계' },
  { name: '카드 상성: 인어 > 스컬킹 > 해적 > 인어', desc: '기본 서열은 스컬킹 > 해적 > 인어 > 검정(트럼프) > 리드 수트지만, 인어와 스컬킹이 함께 나오면 인어가 승리!', tag: '서열' },
  { name: '예측 적중 점수 & 보너스', desc: '0승 성공 +10×라운드(실패 -10×라운드), 1승↑ 성공 +20×예측+보너스(해적→인어 +30 / 스컬킹→해적 +30 / 인어→스컬킹 +40).', tag: '정산' },
  { name: '리드 수트 따라 내기', desc: '선 플레이어가 낸 일반/검정 색이 있으면 반드시 같은 색을 내야 하며, 특수 카드는 언제든 낼 수 있습니다.', tag: '규칙' },
];

const CATCH_MIND_GUIDE = [
  { name: '제시어 선택 & 실시간 드로잉', desc: '출제자는 10초 안에 3개의 제시어 중 하나를 고르고 60~90초 동안 그림을 그립니다.', tag: '1단계' },
  { name: '정답 입력 (띄어쓰기 무시)', desc: '채팅/정답 칸에 제시어를 입력하면 즉시 정답! 첫 정답자 +3점, 출제자 +2점을 얻습니다.', tag: '점수' },
  { name: '자동 힌트 시스템', desc: '남은 시간 30초에 글자 수 힌트, 15초에 첫 글자 초성이 자동 공개됩니다.', tag: '힌트' },
];

const INDIAN_POKER_GUIDE = [
  { name: '내 카드만 비공개!', desc: '1~10 카드 2벌(20장) 중 1장을 받아 이마에 붙입니다. 상대 카드는 모두 보이고 내 카드만 안 보입니다.', tag: '핵심' },
  { name: '높은 숫자 승리 & 동률 분배', desc: '베팅 라운드 후 쇼다운에서 가장 높은 숫자가 승리하며, 동률이면 팟을 균등 분배합니다.', tag: '판정' },
  { name: '10 카드 폴드 페널티', desc: '10 카드를 들고 폴드하면 앤티 × 5의 추가 페널티를 팟에 납부합니다!', tag: '주의' },
];

export const HandRankingsModal: React.FC<HandRankingsModalProps> = ({
  open,
  gameType,
  onClose,
  fourColor,
}) => {
  if (!open) return null;
  const meta = getGameMeta(gameType);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 short:p-2"
      role="dialog"
      aria-modal="true"
      aria-labelledby="rankings-title"
    >
      <div className="flex max-h-[86dvh] w-full max-w-xl flex-col rounded-xl border border-[#D4AF37]/30 bg-[#0D1A14] text-[#F5F2EB] shadow-2xl">
        <div className="flex items-center justify-between px-6 py-4 short:px-4 short:py-2.5 border-b border-white/10">
          <h2 id="rankings-title" className="text-lg font-bold text-[#F5E0A3]">
            {meta.titleKo} 족보 · 규칙 가이드
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="rounded-lg p-1.5 text-[#9AA8A0] hover:bg-white/10 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="overflow-y-auto px-6 py-4 space-y-2.5">
          {(gameType === 'holdem' || gameType === 'seven_poker') &&
            HAND_GUIDE.map((row) => (
              <div
                key={row.name}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 rounded-lg border border-white/10 bg-[#08120E] px-3.5 py-2.5"
              >
                <div>
                  <div className="text-sm font-bold text-white">{row.name}</div>
                  <div className="text-xs text-[#9AA8A0]">{row.desc}</div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {row.cards.map((c, idx) => (
                    <PlayingCard key={idx} card={c} size="xs" fourColor={fourColor} />
                  ))}
                </div>
              </div>
            ))}

          {(gameType === 'seotda_2' || gameType === 'seotda_3') &&
            SEOTDA_GUIDE.map((row) => (
              <div
                key={row.name}
                className="flex items-center justify-between gap-3 rounded-lg border border-white/10 bg-[#08120E] px-4 py-3"
              >
                <div>
                  <div className="text-sm font-bold text-white">{row.name}</div>
                  <div className="text-xs text-[#9AA8A0] mt-0.5">{row.desc}</div>
                </div>
                <span className="rounded bg-[#D4AF37]/20 px-2 py-1 text-xs font-bold text-[#F5E0A3] whitespace-nowrap">
                  {row.tier}
                </span>
              </div>
            ))}

          {gameType === 'gostop' &&
            GOSTOP_GUIDE.map((row) => (
              <div
                key={row.name}
                className="flex items-center justify-between gap-3 rounded-lg border border-white/10 bg-[#08120E] px-4 py-3"
              >
                <div>
                  <div className="text-sm font-bold text-white">{row.name}</div>
                  <div className="text-xs text-[#9AA8A0] mt-0.5">{row.desc}</div>
                </div>
                <span className="rounded bg-emerald-950/70 border border-emerald-500/30 px-2.5 py-1 text-xs font-mono-num font-bold text-emerald-300 whitespace-nowrap">
                  {row.pts}
                </span>
              </div>
            ))}

          {(gameType === 'liars_dice' ||
            gameType === 'yacht_dice' ||
            gameType === 'president' ||
            gameType === 'lexio' ||
            gameType === 'blackjack' ||
            gameType === 'onecard' ||
            gameType === 'liar_game' ||
            gameType === 'bluemarble' ||
            gameType === 'skull_king' ||
            gameType === 'catch_mind' ||
            gameType === 'indian_poker') && (
            <>
              {gameType === 'lexio' && (
                <div className="overflow-hidden rounded-xl border border-orange-400/35 bg-black/50 mb-3">
                  <img
                    src="/assets/aistudio/IMG_6954_007a88ee.jfif"
                    alt="렉시오 공식 족보 카드"
                    className="w-full max-h-[340px] object-contain mx-auto"
                  />
                </div>
              )}
              {(gameType === 'blackjack'
                ? BLACKJACK_GUIDE
                : gameType === 'onecard'
                  ? ONECARD_GUIDE
                  : gameType === 'liar_game'
                    ? LIAR_GAME_GUIDE
                    : gameType === 'bluemarble'
                      ? BLUEMARBLE_GUIDE
                      : gameType === 'skull_king'
                        ? SKULL_KING_GUIDE
                        : gameType === 'catch_mind'
                          ? CATCH_MIND_GUIDE
                          : gameType === 'indian_poker'
                            ? INDIAN_POKER_GUIDE
                            : gameType === 'liars_dice'
                              ? LIARS_GUIDE
                              : gameType === 'yacht_dice'
                                ? YACHT_GUIDE
                                : gameType === 'president'
                                  ? PRESIDENT_GUIDE
                                  : LEXIO_GUIDE
              ).map((row) => (
                <div
                  key={row.name}
                  className="flex items-center justify-between gap-3 rounded-lg border border-white/10 bg-[#08120E] px-4 py-3"
                >
                  <div>
                    <div className="text-sm font-bold text-white">{row.name}</div>
                    <div className="text-xs text-[#9AA8A0] mt-0.5">{row.desc}</div>
                  </div>
                  <span className="rounded bg-[#D4AF37]/20 border border-[#D4AF37]/35 px-2.5 py-1 text-xs font-bold text-[#F5E0A3] whitespace-nowrap">
                    {row.tag}
                  </span>
                </div>
              ))}
            </>
          )}
        </div>
      </div>
    </div>
  );
};

interface SeatChipSummary {
  playerId: string;
  name: string;
  chips: number;
  isBot: boolean;
}

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  roomId: string;
  roomName?: string;
  isHost: boolean;
  paused: boolean;
  startingChips?: number;
  seats?: SeatChipSummary[];
  onGrantChips?: (targetPlayerId: string, amount: number) => void;
  showFourColor?: boolean;
  fourColor: boolean;
  muted: boolean;
  voiceEnabled: boolean;
  autoPlay?: boolean;
  onToggleFourColor: () => void;
  onToggleMuted: () => void;
  onToggleVoice: () => void;
  onToggleAutoPlay?: () => void;
  onTogglePause: () => void;
  onLeaveRoom: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  onClose,
  roomId,
  roomName,
  isHost,
  paused,
  startingChips = 10000,
  seats = [],
  onGrantChips,
  showFourColor = true,
  fourColor,
  muted,
  voiceEnabled,
  autoPlay = false,
  onToggleFourColor,
  onToggleMuted,
  onToggleVoice,
  onToggleAutoPlay,
  onTogglePause,
  onLeaveRoom,
}) => {
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [grantAmount, setGrantAmount] = useState<number>(startingChips);
  const [grantedId, setGrantedId] = useState<string | null>(null);

  useEffect(() => {
    setGrantAmount(startingChips);
  }, [startingChips, open]);

  if (!open) return null;

  const handleGrant = (playerId: string) => {
    const clean = Math.max(1, Math.min(10000000, Math.round(Number(grantAmount) || startingChips)));
    onGrantChips?.(playerId, clean);
    setGrantedId(playerId);
    setTimeout(() => setGrantedId((cur) => (cur === playerId ? null : cur)), 1500);
  };

  const handleCopyInvite = async () => {
    const url = `${window.location.origin}/?room=${roomId}`;
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      // Fallback ignored in restricted environments
    }
    setCopiedInvite(true);
    setTimeout(() => setCopiedInvite(false), 2200);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 short:p-2"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-title"
    >
      <div className="max-h-[90dvh] w-full max-w-sm overflow-y-auto rounded-xl border border-[#D4AF37]/30 bg-[#0D1A14] p-5 sm:p-6 short:p-3.5 text-[#F5F2EB] shadow-2xl">
        <div className="flex items-center justify-between pb-4 border-b border-white/10">
          <h2 id="settings-title" className="text-lg font-bold text-[#F5E0A3]">
            테이블 설정 및 메뉴
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="rounded-lg p-1.5 text-[#9AA8A0] hover:bg-white/10 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 space-y-3">
          {/* Room Code & Invite Share Box */}
          <div className="flex items-center justify-between gap-3 rounded-lg border border-[#D4AF37]/35 bg-[#08120E] px-4 py-3">
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-[#9AA8A0] truncate">
                {roomName ? `${roomName} · 방 코드` : '방 코드'}
              </div>
              <div className="mt-0.5 font-mono-num text-base font-extrabold tracking-widest text-[#F5E0A3]">
                {roomId}
              </div>
            </div>
            <button
              type="button"
              onClick={handleCopyInvite}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-[#D4AF37]/45 bg-[#12241C] px-3 py-1.5 text-xs font-bold text-[#F5E0A3] hover:bg-[#193227] transition-colors whitespace-nowrap"
            >
              {copiedInvite ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copiedInvite ? '복사됨!' : '초대 복사'}</span>
            </button>
          </div>

          {showFourColor && (
            <button
              type="button"
              onClick={onToggleFourColor}
              className="flex w-full items-center justify-between rounded-lg border border-white/10 bg-[#08120E] px-4 py-3 text-sm hover:border-white/25"
            >
              <span>4컬러 덱 (♦ 파랑 · ♣ 초록)</span>
              <span className={`font-semibold ${fourColor ? 'text-[#10B981]' : 'text-[#7D8C84]'}`}>
                {fourColor ? '사용 중' : '꺼짐'}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={onToggleMuted}
            className="flex w-full items-center justify-between rounded-lg border border-white/10 bg-[#08120E] px-4 py-3 text-sm hover:border-white/25"
          >
            <span className="inline-flex items-center gap-2">
              {muted ? <VolumeX className="h-4 w-4 text-rose-400" /> : <Volume2 className="h-4 w-4 text-[#D4AF37]" />}
              <span>효과음 (카드 · 화투 · 칩 사운드)</span>
            </span>
            <span className={`font-semibold ${!muted ? 'text-[#10B981]' : 'text-[#7D8C84]'}`}>
              {muted ? '음소거' : '켜짐'}
            </span>
          </button>

          <button
            type="button"
            onClick={onToggleVoice}
            className="flex w-full items-center justify-between rounded-lg border border-white/10 bg-[#08120E] px-4 py-3 text-sm hover:border-white/25"
          >
            <span>영어 보이스 (Check · Call · Bet)</span>
            <span className={`font-semibold ${voiceEnabled && !muted ? 'text-[#10B981]' : 'text-[#7D8C84]'}`}>
              {voiceEnabled && !muted ? '켜짐' : '꺼짐'}
            </span>
          </button>

          <AudioVolumePanel muted={muted} onToggleMuted={onToggleMuted} />

          {onToggleAutoPlay && (
            <button
              type="button"
              data-toggle-autoplay="true"
              onClick={onToggleAutoPlay}
              className={`flex w-full items-center justify-between rounded-lg border px-4 py-3 text-sm transition-colors ${
                autoPlay
                  ? 'border-emerald-400/70 bg-emerald-950/45 text-emerald-100'
                  : 'border-white/10 bg-[#08120E] hover:border-white/25'
              }`}
            >
              <span>자동 베팅 · 추천대로 자동 플레이</span>
              <span className={`font-bold ${autoPlay ? 'text-emerald-300' : 'text-[#7D8C84]'}`}>
                {autoPlay ? '켜짐 (ON)' : '꺼짐'}
              </span>
            </button>
          )}

          {isHost && onGrantChips && seats.length > 0 && (
            <div className="rounded-lg border border-emerald-500/30 bg-[#081510] p-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-emerald-300">플레이어 자금 추가 지급 (방장)</span>
                <span className="text-[10px] text-[#8D9C94]">파산 친구 충전</span>
              </div>
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  min={1}
                  max={10000000}
                  step={100}
                  value={grantAmount}
                  onChange={(e) => setGrantAmount(Math.max(1, Number(e.target.value) || 0))}
                  aria-label="지급할 금액"
                  className="flex-1 min-w-0 rounded-lg border border-white/15 bg-[#060E0B] px-2.5 py-1.5 text-xs font-mono-num font-bold text-[#F5E0A3] focus:border-[#D4AF37] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setGrantAmount(startingChips)}
                  className="shrink-0 rounded-md border border-white/15 bg-white/5 px-2 py-1.5 text-[10px] font-semibold text-[#D4DDD8] hover:bg-white/10"
                >
                  기본금
                </button>
                <button
                  type="button"
                  onClick={() => setGrantAmount(10000)}
                  className="shrink-0 rounded-md border border-white/15 bg-white/5 px-2 py-1.5 text-[10px] font-semibold text-[#D4DDD8] hover:bg-white/10"
                >
                  1만
                </button>
              </div>
              <div className="max-h-36 overflow-y-auto space-y-1.5 pr-0.5">
                {seats.map((s) => {
                  const isBroke = s.chips <= 0;
                  return (
                    <div
                      key={s.playerId}
                      className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-xs ${
                        isBroke
                          ? 'border-rose-500/50 bg-rose-950/30'
                          : 'border-white/10 bg-[#0A1812]'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate font-semibold text-white">{s.name}</span>
                          {isBroke && (
                            <span className="shrink-0 rounded bg-rose-500/30 px-1 py-0.5 text-[9px] font-extrabold text-rose-200">
                              파산
                            </span>
                          )}
                        </div>
                        <div className={`font-mono-num text-[11px] font-bold ${isBroke ? 'text-rose-300' : 'text-[#9AA8A0]'}`}>
                          {s.chips.toLocaleString()} 칩
                        </div>
                      </div>
                      <button
                        type="button"
                        data-grant-player={s.playerId}
                        onClick={() => handleGrant(s.playerId)}
                        className="shrink-0 rounded-md bg-emerald-500/90 px-2.5 py-1 text-[11px] font-extrabold text-[#052014] hover:bg-emerald-400 whitespace-nowrap"
                      >
                        {grantedId === s.playerId ? '지급됨!' : `+ 지급`}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {isHost && (
            <button
              type="button"
              onClick={() => {
                onTogglePause();
                onClose();
              }}
              className="flex w-full items-center justify-between rounded-lg border border-[#D4AF37]/30 bg-[#13251D] px-4 py-3 text-sm font-medium text-[#F5E0A3] hover:bg-[#193227]"
            >
              <span>{paused ? '게임 재개하기' : '게임 일시정지 (방장)'}</span>
              <span className="text-xs opacity-80">{paused ? 'PAUSED' : 'LIVE'}</span>
            </button>
          )}

          <div className="pt-3 border-t border-white/10 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={onLeaveRoom}
              className="flex-1 rounded-lg border border-rose-500/40 bg-rose-950/30 py-2.5 text-sm font-semibold text-rose-300 hover:bg-rose-900/40"
            >
              게임 선택으로 나가기
            </button>
            <button
              type="button"
              onClick={onClose}
              className="flex-1 rounded-lg bg-white/10 py-2.5 text-sm font-semibold text-white hover:bg-white/15"
            >
              계속 플레이
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
