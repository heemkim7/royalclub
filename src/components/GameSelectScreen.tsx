import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { DoorOpen, Play, Plus, RefreshCw, Users } from 'lucide-react';
import { GAME_CATALOG } from '../games/registry';
import type { GameCategory, GameType } from '../games/registry';
import { preloadHoldem3DAssets } from '../holdem3d/preload';

interface LobbyRoomSummary {
  roomId: string;
  gameType: GameType;
  gameTitleKo: string;
  accentColor: string;
  roomName: string;
  hostName: string;
  players: number;
  humanCount: number;
  maxSeats: number;
  startingChips: number;
  stakeLabel: string;
  isWaiting: boolean;
}

interface GameSelectScreenProps {
  nickname: string;
  onNicknameChange: (value: string) => void;
  onQuickStartGame: (gameType: GameType) => void;
  onCreateGameRoom: (gameType: GameType) => void;
  onJoinRoom: (roomId: string) => void;
  onOpenJoin: () => void;
  onOpenHoldem3D: () => void;
  connected: boolean;
  pendingRoomCode: string | null;
}

function GameCardEmblem({ gameType }: { gameType: GameType }) {
  if (gameType === 'holdem') {
    return (
      <svg viewBox="0 0 64 46" className="h-11 w-14 shrink-0" aria-hidden="true">
        <rect x="4" y="5" width="24" height="34" rx="4" fill="#FFFDF8" stroke="#D4AF37" strokeWidth="1.5" transform="rotate(-8 16 22)" />
        <rect x="28" y="5" width="24" height="34" rx="4" fill="#FFFDF8" stroke="#D4AF37" strokeWidth="1.5" transform="rotate(8 40 22)" />
        <path d="M16 16C13 20 10 22 10 25a3 3 0 0 0 4.8 2.4l-.6 2.6h3.6l-.6-2.6A3 3 0 0 0 22 25c0-3-3-5-6-9Z" fill="#181B20" transform="rotate(-8 16 22)" />
        <path d="M40 29l-1-1C34.5 24 32 21.6 32 18.7a3.8 3.8 0 0 1 6.7-2.4A3.8 3.8 0 0 1 48 18.7c0 2.9-2.5 5.3-7 9.3l-1 1Z" fill="#C81E2B" transform="rotate(8 40 22)" />
      </svg>
    );
  }
  if (gameType === 'seven_poker') {
    return (
      <svg viewBox="0 0 64 46" className="h-11 w-14 shrink-0" aria-hidden="true">
        <rect x="4" y="6" width="22" height="32" rx="4" fill="#0F2A44" stroke="#38BDF8" strokeWidth="1.4" transform="rotate(-10 15 22)" />
        <rect x="20" y="6" width="22" height="32" rx="4" fill="#FFFDF8" stroke="#38BDF8" strokeWidth="1.4" />
        <rect x="36" y="6" width="22" height="32" rx="4" fill="#FFFDF8" stroke="#D4AF37" strokeWidth="1.4" transform="rotate(10 47 22)" />
        <text x="31" y="25" textAnchor="middle" fontSize="14" fontWeight="bold" fill="#0284C7">7</text>
        <path d="M47 16L52 22L47 28L42 22Z" fill="#C81E2B" transform="rotate(10 47 22)" />
      </svg>
    );
  }
  if (gameType === 'seotda_2') {
    return (
      <svg viewBox="0 0 64 46" className="h-11 w-14 shrink-0" aria-hidden="true">
        <rect x="8" y="4" width="22" height="36" rx="3" fill="#FFF7ED" stroke="#DC2626" strokeWidth="2" transform="rotate(-7 19 22)" />
        <circle cx="21" cy="14" r="5" fill="#DC2626" transform="rotate(-7 19 22)" />
        <text x="19" y="34" textAnchor="middle" fontSize="9" fontWeight="900" fill="#7F1D1D" transform="rotate(-7 19 22)">3광</text>
        <rect x="30" y="4" width="22" height="36" rx="3" fill="#1E293B" stroke="#F43F5E" strokeWidth="2" transform="rotate(7 41 22)" />
        <circle cx="42" cy="16" r="6" fill="#FEF08A" transform="rotate(7 41 22)" />
        <text x="41" y="34" textAnchor="middle" fontSize="9" fontWeight="900" fill="#FEF08A" transform="rotate(7 41 22)">8광</text>
      </svg>
    );
  }
  if (gameType === 'seotda_3') {
    return (
      <svg viewBox="0 0 64 46" className="h-11 w-14 shrink-0" aria-hidden="true">
        <rect x="4" y="6" width="20" height="33" rx="3" fill="#FFFDF7" stroke="#FB923C" strokeWidth="1.8" transform="rotate(-12 14 22)" />
        <rect x="22" y="5" width="20" height="33" rx="3" fill="#FFFDF7" stroke="#DC2626" strokeWidth="1.8" />
        <rect x="40" y="6" width="20" height="33" rx="3" fill="#FFFDF7" stroke="#F59E0B" strokeWidth="1.8" transform="rotate(12 50 22)" />
        <circle cx="32" cy="16" r="6" fill="#DC2626" />
        <text x="32" y="32" textAnchor="middle" fontSize="8.5" fontWeight="900" fill="#9A3412">3장택2</text>
      </svg>
    );
  }
  if (gameType === 'gostop') {
    return (
      <svg viewBox="0 0 64 46" className="h-11 w-14 shrink-0" aria-hidden="true">
        <rect x="6" y="5" width="22" height="35" rx="3" fill="#FFF1F2" stroke="#10B981" strokeWidth="1.8" transform="rotate(-8 17 22)" />
        <circle cx="17" cy="16" r="5" fill="#EC4899" transform="rotate(-8 17 22)" />
        <rect x="30" y="5" width="22" height="35" rx="3" fill="#FEFCE8" stroke="#D4AF37" strokeWidth="1.8" transform="rotate(8 41 22)" />
        <ellipse cx="41" cy="21" rx="7" ry="4.5" fill="#FACC15" transform="rotate(8 41 22)" />
        <text x="41" y="34" textAnchor="middle" fontSize="8" fontWeight="900" fill="#065F46" transform="rotate(8 41 22)">고도리</text>
      </svg>
    );
  }
  if (gameType === 'liars_dice') {
    return (
      <svg viewBox="0 0 64 46" className="h-11 w-14 shrink-0" aria-hidden="true">
        <rect x="7" y="10" width="24" height="24" rx="5" fill="#FFFDF7" stroke="#D4AF37" strokeWidth="1.6" transform="rotate(-10 19 22)" />
        <path d="M19 15L21 19.5L26 20L22.3 23.2L23.3 28L19 25.5L14.7 28L15.7 23.2L12 20L17 19.5Z" fill="#C81E2B" transform="rotate(-10 19 22)" />
        <rect x="31" y="9" width="24" height="24" rx="5" fill="#FFFDF7" stroke="#10B981" strokeWidth="1.6" transform="rotate(10 43 21)" />
        <circle cx="38" cy="16" r="2.2" fill="#181B20" transform="rotate(10 43 21)" />
        <circle cx="48" cy="16" r="2.2" fill="#181B20" transform="rotate(10 43 21)" />
        <circle cx="43" cy="21" r="2.2" fill="#181B20" transform="rotate(10 43 21)" />
        <circle cx="38" cy="26" r="2.2" fill="#181B20" transform="rotate(10 43 21)" />
        <circle cx="48" cy="26" r="2.2" fill="#181B20" transform="rotate(10 43 21)" />
      </svg>
    );
  }
  if (gameType === 'yacht_dice') {
    return (
      <svg viewBox="0 0 64 46" className="h-11 w-14 shrink-0" aria-hidden="true">
        <rect x="6" y="12" width="16" height="16" rx="3.5" fill="#FFFDF7" stroke="#38BDF8" strokeWidth="1.4" transform="rotate(-8 14 20)" />
        <circle cx="14" cy="20" r="2.5" fill="#C81E2B" transform="rotate(-8 14 20)" />
        <rect x="24" y="8" width="18" height="18" rx="4" fill="#FFFDF7" stroke="#D4AF37" strokeWidth="1.6" />
        <circle cx="29" cy="13" r="1.8" fill="#181B20" />
        <circle cx="37" cy="13" r="1.8" fill="#181B20" />
        <circle cx="29" cy="21" r="1.8" fill="#181B20" />
        <circle cx="37" cy="21" r="1.8" fill="#181B20" />
        <rect x="42" y="14" width="16" height="16" rx="3.5" fill="#FFFDF7" stroke="#38BDF8" strokeWidth="1.4" transform="rotate(10 50 22)" />
        <text x="32" y="40" textAnchor="middle" fontSize="9.5" fontWeight="900" fill="#38BDF8">YACHT 50</text>
      </svg>
    );
  }
  if (gameType === 'lexio') {
    return (
      <svg viewBox="0 0 64 46" className="h-11 w-14 shrink-0" aria-hidden="true">
        <rect x="4" y="6" width="18" height="33" rx="3.5" fill="#0C1C2B" stroke="#38BDF8" strokeWidth="1.5" transform="rotate(-10 13 22)" />
        <text x="13" y="21" textAnchor="middle" fontSize="10" fontWeight="900" fill="#38BDF8" transform="rotate(-10 13 22)">3</text>
        <text x="13" y="33" textAnchor="middle" fontSize="9" fontWeight="900" fill="#38BDF8" transform="rotate(-10 13 22)">云</text>
        <rect x="23" y="5" width="18" height="34" rx="3.5" fill="#0A2216" stroke="#4ADE80" strokeWidth="1.5" />
        <text x="32" y="21" textAnchor="middle" fontSize="10" fontWeight="900" fill="#4ADE80">13</text>
        <text x="32" y="34" textAnchor="middle" fontSize="9" fontWeight="900" fill="#4ADE80">月</text>
        <rect x="42" y="6" width="18" height="33" rx="3.5" fill="#291012" stroke="#F87171" strokeWidth="1.5" transform="rotate(10 51 22)" />
        <text x="51" y="21" textAnchor="middle" fontSize="10" fontWeight="900" fill="#FFFFFF" transform="rotate(10 51 22)">2</text>
        <text x="51" y="33" textAnchor="middle" fontSize="9" fontWeight="900" fill="#F87171" transform="rotate(10 51 22)">日</text>
      </svg>
    );
  }
  if (gameType === 'blackjack') {
    return (
      <svg viewBox="0 0 64 46" className="h-11 w-14 shrink-0" aria-hidden="true">
        <rect x="6" y="6" width="22" height="33" rx="4" fill="#FFFDF8" stroke="#10B981" strokeWidth="1.6" transform="rotate(-8 17 22)" />
        <text x="17" y="21" textAnchor="middle" fontSize="11" fontWeight="900" fill="#181B20" transform="rotate(-8 17 22)">A</text>
        <path d="M17 24C15 27 13 28.5 13 30.5a2.2 2.2 0 0 0 3.5 1.8l-.4 1.9h2.2l-.4-1.9A2.2 2.2 0 0 0 21 30.5c0-2-2-3.5-4-6.5Z" fill="#181B20" transform="rotate(-8 17 22)" />
        <rect x="30" y="6" width="22" height="33" rx="4" fill="#FFFDF8" stroke="#D4AF37" strokeWidth="1.6" transform="rotate(8 41 22)" />
        <text x="41" y="22" textAnchor="middle" fontSize="11" fontWeight="900" fill="#C81E2B" transform="rotate(8 41 22)">K</text>
        <text x="41" y="34" textAnchor="middle" fontSize="9.5" fontWeight="900" fill="#059669" transform="rotate(8 41 22)">21</text>
      </svg>
    );
  }
  if (gameType === 'onecard') {
    return (
      <svg viewBox="0 0 64 46" className="h-11 w-14 shrink-0" aria-hidden="true">
        <rect x="6" y="6" width="22" height="33" rx="4" fill="#2A0C1E" stroke="#FB7185" strokeWidth="1.6" transform="rotate(-10 17 22)" />
        <text x="17" y="24" textAnchor="middle" fontSize="10" fontWeight="900" fill="#FACC15" transform="rotate(-10 17 22)">+7</text>
        <text x="17" y="34" textAnchor="middle" fontSize="7" fontWeight="900" fill="#FFF1F2" transform="rotate(-10 17 22)">JOKER</text>
        <rect x="30" y="6" width="22" height="33" rx="4" fill="#FFFDF8" stroke="#F43F5E" strokeWidth="1.6" transform="rotate(9 41 22)" />
        <text x="41" y="21" textAnchor="middle" fontSize="12" fontWeight="900" fill="#C81E2B" transform="rotate(9 41 22)">2</text>
        <text x="41" y="33" textAnchor="middle" fontSize="8" fontWeight="900" fill="#E11D48" transform="rotate(9 41 22)">+2</text>
      </svg>
    );
  }
  if (gameType === 'liar_game') {
    return (
      <svg viewBox="0 0 64 46" className="h-11 w-14 shrink-0" aria-hidden="true">
        <rect x="6" y="6" width="24" height="33" rx="4" fill="#1E1726" stroke="#F59E0B" strokeWidth="1.6" transform="rotate(-7 18 22)" />
        <circle cx="18" cy="20" r="6" fill="none" stroke="#F59E0B" strokeWidth="2" transform="rotate(-7 18 22)" />
        <line x1="22.5" y1="24.5" x2="26" y2="28" stroke="#F59E0B" strokeWidth="2" strokeLinecap="round" transform="rotate(-7 18 22)" />
        <rect x="32" y="6" width="24" height="33" rx="4" fill="#3B0D14" stroke="#F43F5E" strokeWidth="1.6" transform="rotate(7 44 22)" />
        <text x="44" y="26" textAnchor="middle" fontSize="9.5" fontWeight="900" fill="#FECDD3" transform="rotate(7 44 22)">LIAR!</text>
      </svg>
    );
  }
  if (gameType === 'bluemarble') {
    return (
      <svg viewBox="0 0 64 46" className="h-11 w-14 shrink-0" aria-hidden="true">
        <rect x="6" y="6" width="52" height="34" rx="5" fill="#0B241B" stroke="#D4AF37" strokeWidth="1.6" />
        <circle cx="24" cy="23" r="11" fill="#0284C7" stroke="#38BDF8" strokeWidth="1.2" />
        <path d="M18 19Q23 15 28 20T25 29Q19 28 18 19Z" fill="#34D399" />
        <rect x="38" y="13" width="13" height="13" rx="3" fill="#FFFDF7" stroke="#D4AF37" strokeWidth="1.2" />
        <circle cx="44.5" cy="19.5" r="2.2" fill="#C81E2B" />
        <text x="44.5" y="35" textAnchor="middle" fontSize="7" fontWeight="900" fill="#F5E0A3">WORLD</text>
      </svg>
    );
  }
  if (gameType === 'skull_king') {
    return (
      <svg viewBox="0 0 64 46" className="h-11 w-14 shrink-0" aria-hidden="true">
        <rect x="7" y="5" width="23" height="34" rx="4" fill="#0B192C" stroke="#38BDF8" strokeWidth="1.6" transform="rotate(-8 18 22)" />
        <circle cx="18" cy="20" r="6" fill="#0284C7" stroke="#BAE6FD" strokeWidth="1.2" transform="rotate(-8 18 22)" />
        <path d="M13 28Q18 24 23 28" stroke="#7DD3FC" strokeWidth="2" fill="none" transform="rotate(-8 18 22)" />
        <rect x="31" y="5" width="25" height="35" rx="4" fill="#18121E" stroke="#D4AF37" strokeWidth="1.8" transform="rotate(8 43 22)" />
        <path d="M37 15L40 19L43.5 14L47 19L50 15L49 21H38Z" fill="#FACC15" transform="rotate(8 43 22)" />
        <circle cx="43.5" cy="27" r="5" fill="#F5F2EB" transform="rotate(8 43 22)" />
        <circle cx="41.8" cy="26.5" r="1.1" fill="#18121E" transform="rotate(8 43 22)" />
        <circle cx="45.2" cy="26.5" r="1.1" fill="#18121E" transform="rotate(8 43 22)" />
      </svg>
    );
  }
  if (gameType === 'catch_mind') {
    return (
      <svg viewBox="0 0 64 46" className="h-11 w-14 shrink-0" aria-hidden="true">
        <rect x="8" y="6" width="38" height="32" rx="6" fill="#FFFDF8" stroke="#F472B6" strokeWidth="1.8" />
        <path d="M14 28Q22 14 30 24T40 16" stroke="#EC4899" strokeWidth="2.5" strokeLinecap="round" fill="none" />
        <circle cx="17" cy="14" r="2.2" fill="#3B82F6" />
        <circle cx="24" cy="12" r="2.2" fill="#22C55E" />
        <circle cx="31" cy="13" r="2.2" fill="#EAB308" />
        <path d="M40 30L53 12L57 15L44 33L38 35Z" fill="#F59E0B" stroke="#78350F" strokeWidth="1" />
      </svg>
    );
  }
  if (gameType === 'indian_poker') {
    return (
      <svg viewBox="0 0 64 46" className="h-11 w-14 shrink-0" aria-hidden="true">
        <rect x="8" y="6" width="23" height="34" rx="4" fill="#1E293B" stroke="#D4AF37" strokeWidth="1.6" transform="rotate(-10 19 23)" />
        <text x="19" y="29" textAnchor="middle" fontSize="16" fontWeight="900" fill="#F5E0A3" transform="rotate(-10 19 23)">?</text>
        <rect x="31" y="6" width="24" height="34" rx="4" fill="#FFFDF8" stroke="#FB7185" strokeWidth="1.8" transform="rotate(9 43 23)" />
        <text x="43" y="29" textAnchor="middle" fontSize="15" fontWeight="900" fill="#E11D48" transform="rotate(9 43 23)">10</text>
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 64 46" className="h-11 w-14 shrink-0" aria-hidden="true">
      <rect x="10" y="7" width="22" height="32" rx="4" fill="#2A1042" stroke="#D4AF37" strokeWidth="1.6" transform="rotate(-8 21 23)" />
      <path d="M21 15L24 20L29 18L27 27H15L13 18L18 20Z" fill="#F5E0A3" transform="rotate(-8 21 23)" />
      <rect x="30" y="7" width="22" height="32" rx="4" fill="#FFFDF8" stroke="#A855F7" strokeWidth="1.6" transform="rotate(8 41 23)" />
      <text x="41" y="27" textAnchor="middle" fontSize="14" fontWeight="900" fill="#7E22CE" transform="rotate(8 41 23)">2</text>
    </svg>
  );
}

const CATEGORY_TABS: { id: GameCategory; label: string }[] = [
  { id: 'all', label: '전체 게임 (16)' },
  { id: 'card', label: '카드 · 화투 (9)' },
  { id: 'board', label: '보드 · 파티 (7)' },
];

export const GameSelectScreen: React.FC<GameSelectScreenProps> = ({
  nickname,
  onNicknameChange,
  onQuickStartGame,
  onCreateGameRoom,
  onJoinRoom,
  onOpenJoin,
  onOpenHoldem3D,
  connected,
  pendingRoomCode,
}) => {
  const [category, setCategory] = useState<GameCategory>('all');
  const [openRooms, setOpenRooms] = useState<LobbyRoomSummary[]>([]);
  const [refreshingRooms, setRefreshingRooms] = useState(false);

  const fetchRooms = useCallback(async (showSpin = false) => {
    if (showSpin) setRefreshingRooms(true);
    try {
      const res = await fetch('/api/rooms');
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data.rooms)) setOpenRooms(data.rooms);
    } catch {
      // Ignore transient network errors during poll
    } finally {
      if (showSpin) setRefreshingRooms(false);
    }
  }, []);

  useEffect(() => {
    fetchRooms(false);
    const timer = window.setInterval(() => fetchRooms(false), 3000);
    return () => window.clearInterval(timer);
  }, [fetchRooms]);

  useEffect(() => {
    void preloadHoldem3DAssets();
  }, []);

  const filteredGames = useMemo(
    () => (category === 'all' ? GAME_CATALOG : GAME_CATALOG.filter((g) => g.category === category)),
    [category]
  );

  return (
    <main className="relative flex min-h-[100dvh] w-full flex-col justify-between overflow-x-hidden bg-[#060C0A] text-[#F5F2EB]">
      {/* Las Vegas Luxury Lounge Backdrop */}
      <div className="pointer-events-none fixed inset-0">
        <img
          src="/src/assets/images/vegas_lounge_hero_1796958820206.jpg"
          alt="라스베가스 로열 카지노 라운지"
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover object-center opacity-55"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#060C0A]/88 via-[#060C0A]/70 to-[#060C0A]/96" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(212,175,55,0.14),transparent_62%)]" />
      </div>

      {/* Top Header Strip */}
      <header className="relative z-10 mx-auto flex w-full max-w-6xl items-center justify-between px-4 pt-4 sm:px-10 short:pt-2.5">
        <div className="flex items-center gap-3">
          <svg viewBox="0 0 36 36" className="h-8 w-8 text-[#D4AF37]" aria-hidden="true">
            <circle cx="18" cy="18" r="16" fill="#0C1913" stroke="currentColor" strokeWidth="1.5" />
            <path
              d="M18 8L22 14L28 12L25 22H11L8 12L14 14L18 8Z"
              fill="currentColor"
            />
            <rect x="11" y="24" width="14" height="2.5" rx="1" fill="#F5E0A3" />
          </svg>
          <div>
            <div className="font-display text-sm sm:text-base font-bold tracking-[0.18em] text-[#F5E0A3] uppercase">
              Royal Vegas Club
            </div>
            <div className="text-[11px] text-[#9AA8A0]">프라이빗 멀티플레이 카드 라운지</div>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onOpenJoin}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4AF37]/45 bg-[#11221B]/90 px-3.5 py-2 text-xs sm:text-sm font-semibold text-[#F5E0A3] hover:bg-[#193328] transition-colors whitespace-nowrap"
          >
            <DoorOpen className="h-4 w-4" />
            <span>방 코드 입장</span>
          </button>
          <span
            data-connection-status={connected ? 'connected' : 'connecting'}
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] sm:text-xs font-medium whitespace-nowrap ${
              connected
                ? 'border-emerald-500/35 bg-emerald-950/50 text-emerald-200'
                : 'border-amber-400/45 bg-amber-950/60 text-amber-200'
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${
                connected ? 'bg-emerald-400' : 'bg-amber-400 animate-pulse'
              }`}
            />
            <span>{connected ? '서버 연결됨' : '연결 중...'}</span>
          </span>
        </div>
      </header>

      {/* Hero + Nickname Bar */}
      <section className="relative z-10 mx-auto w-full max-w-6xl px-4 pt-5 pb-6 sm:px-10 short:pt-3 short:pb-4">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between short:flex-row short:items-center">
          <div className="max-w-xl">
            <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl short:text-2xl font-bold tracking-tight text-[#FAF6EE]">
              오늘 밤, 어떤 게임을 열까요?
            </h1>
            <p className="mt-2 text-sm sm:text-base short:text-xs text-[#C4CEC8] leading-relaxed">
              캐치마인드·인디언포커·스컬킹·블랙잭·원카드·부루마블부터 홀덤·섯다·고스톱·야추·렉시오까지 16종의 파티&카지노 게임을 친구·AI와 실시간으로 즐기세요.
            </p>
          </div>

          <div className="w-full lg:w-80 short:w-64 shrink-0 rounded-xl border border-[#D4AF37]/30 bg-[#0A1611]/92 p-3 sm:p-3.5 shadow-xl">
            <label htmlFor="nickname-input" className="block text-[11px] font-semibold text-[#D4AF37] mb-1">
              내 테이블 닉네임
            </label>
            <input
              id="nickname-input"
              type="text"
              maxLength={16}
              value={nickname}
              onChange={(e) => onNicknameChange(e.target.value)}
              placeholder="닉네임 입력 (예: 승우)"
              className="w-full rounded-lg border border-white/15 bg-[#060E0B] px-3 py-2 text-sm text-white placeholder-[#6B7A72] focus:border-[#D4AF37] focus:outline-none focus:ring-2 focus:ring-[#D4AF37]/25"
            />
          </div>
        </div>

        {pendingRoomCode && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#D4AF37]/50 bg-[#13251D]/95 px-4 py-3 text-sm text-[#F5E0A3]">
            <span>
              초대받은 방 코드 <strong className="font-mono-num tracking-wider text-white">{pendingRoomCode}</strong> 가 있습니다.
            </span>
            <button
              type="button"
              onClick={onOpenJoin}
              className="rounded-lg bg-[#D4AF37] px-3.5 py-1.5 text-xs font-bold text-[#09120E] hover:bg-[#E2BE4C]"
            >
              지금 입장하기
            </button>
          </div>
        )}

        {/* Live Open Rooms Waiting List (대기실 방 목록) */}
        <section
          aria-label="열린 방 목록"
          data-lobby-rooms="true"
          className="mt-4 rounded-xl border border-[#D4AF37]/30 bg-[#0A1712]/90 p-3 sm:p-4 shadow-xl"
        >
          <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-white/10">
            <div className="flex items-center gap-2 min-w-0">
              <Users className="h-4 w-4 text-[#D4AF37] shrink-0" />
              <h2 className="text-sm font-bold text-[#F5E0A3] truncate">
                열린 방 · 대기실 ({openRooms.length})
              </h2>
              <span className="hidden sm:inline text-[11px] text-[#8D9C94]">
                친구가 만든 방을 클릭해 바로 참가하세요
              </span>
            </div>
            <button
              type="button"
              onClick={() => fetchRooms(true)}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-white/15 bg-[#12241C] px-2.5 py-1 text-[11px] font-semibold text-[#D4DDD8] hover:border-[#D4AF37]/50 hover:text-white whitespace-nowrap"
            >
              <RefreshCw className={`h-3 w-3 ${refreshingRooms ? 'animate-spin' : ''}`} />
              <span>새로고침</span>
            </button>
          </div>

          {openRooms.length === 0 ? (
            <div className="py-3 text-center text-xs text-[#8D9C94]">
              현재 열려 있는 방이 없습니다. 아래에서 새 친구 방을 만들거나 AI 바로 시작을 눌러보세요!
            </div>
          ) : (
            <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {openRooms.map((room) => (
                <div
                  key={room.roomId}
                  data-lobby-room-card={room.roomId}
                  className="flex items-center justify-between gap-2.5 rounded-lg border border-white/10 bg-[#0F2019]/92 px-3 py-2.5 hover:border-[#D4AF37]/45 transition-colors"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span
                        className="rounded px-1.5 py-0.5 text-[10px] font-bold whitespace-nowrap"
                        style={{
                          color: room.accentColor,
                          backgroundColor: `${room.accentColor}1E`,
                          border: `1px solid ${room.accentColor}55`,
                        }}
                      >
                        {room.gameTitleKo}
                      </span>
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] font-semibold whitespace-nowrap ${
                          room.isWaiting
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'bg-amber-500/20 text-amber-200'
                        }`}
                      >
                        {room.isWaiting ? '대기 중' : '진행 중'}
                      </span>
                    </div>
                    <div className="mt-1 truncate text-xs sm:text-sm font-bold text-white">
                      {room.roomName}
                    </div>
                    <div className="mt-0.5 truncate text-[10px] sm:text-[11px] text-[#9AA8A0] tabular-nums">
                      방장 {room.hostName} · {room.players}/{room.maxSeats}명 · {room.stakeLabel} · 시작 {room.startingChips.toLocaleString()}
                    </div>
                  </div>
                  <button
                    type="button"
                    data-join-room={room.roomId}
                    onClick={() => onJoinRoom(room.roomId)}
                    className="shrink-0 rounded-lg bg-[#D4AF37] px-3 py-2 text-xs font-extrabold text-[#09120E] hover:bg-[#E2BE4C] whitespace-nowrap"
                  >
                    참가하기
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Category Filter Tabs */}
        <div className="mt-5 short:mt-3 flex flex-wrap items-center gap-2">
          {CATEGORY_TABS.map((tab) => {
            const active = category === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                data-category-tab={tab.id}
                onClick={() => setCategory(tab.id)}
                className={`rounded-lg border px-3.5 py-1.5 text-xs sm:text-sm font-semibold transition-all whitespace-nowrap ${
                  active
                    ? 'border-[#D4AF37] bg-[#D4AF37]/20 text-[#F5E0A3] shadow-[0_0_16px_rgba(212,175,55,0.2)]'
                    : 'border-white/12 bg-[#0B1712]/85 text-[#9AA8A0] hover:border-white/25 hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Playable Game Cards Grid */}
        <div className="mt-4 short:mt-3 grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {(category === 'all' || category === 'card') && (
            <article
              data-game-card="holdem3d"
              className="group relative flex flex-col justify-between rounded-2xl border border-[#D4AF37]/35 bg-gradient-to-b from-[#1A140C]/95 to-[#08120E]/96 p-5 shadow-[0_14px_38px_rgba(0,0,0,0.65)] transition-all hover:border-[#D4AF37]/70 hover:-translate-y-0.5"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <svg viewBox="0 0 64 46" className="h-11 w-14 shrink-0" aria-hidden="true">
                    <rect x="6" y="8" width="52" height="30" rx="8" fill="#0D3B28" stroke="#D4AF37" strokeWidth="1.6" />
                    <circle cx="32" cy="23" r="7" fill="#C81E2B" />
                    <path d="M18 16h8v14h-8zM38 16h8v14h-8z" fill="#FFFDF8" opacity="0.9" />
                  </svg>
                  <span className="rounded-md border border-[#D4AF37]/40 bg-[#D4AF37]/15 px-2 py-1 text-[11px] font-semibold text-[#F5E0A3] whitespace-nowrap">
                    1인칭 · 로열 미라지
                  </span>
                </div>
                <h2 className="mt-3.5 text-xl font-bold text-white tracking-tight">3D 홀덤</h2>
                <div className="text-[11px] font-semibold tracking-wider uppercase text-[#8D9C94]">
                  First-Person Royal Mirage Hold’em
                </div>
                <p className="mt-2.5 text-xs sm:text-sm leading-relaxed text-[#BCC7C1]">
                  라스베이거스 로열 미라지 카지노 플로어에서 테이블 3에 앉아 즐기는 1인칭 텍사스 홀덤.
                </p>
              </div>
              <div className="mt-5 pt-3 border-t border-white/10">
                <button
                  type="button"
                  data-open-holdem3d="true"
                  onClick={onOpenHoldem3D}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#D4AF37] px-3 py-2.5 text-xs font-bold text-[#09120E] shadow-md hover:bg-[#E2BE4C] active:scale-95 transition-all whitespace-nowrap"
                >
                  입장하기
                </button>
              </div>
            </article>
          )}
          {filteredGames.map((game) => (
            <article
              key={game.id}
              data-game-card={game.id}
              className="group relative flex flex-col justify-between rounded-2xl border border-white/12 bg-gradient-to-b from-[#0E1E17]/95 to-[#08120E]/96 p-5 shadow-[0_14px_38px_rgba(0,0,0,0.65)] transition-all hover:border-[#D4AF37]/55 hover:-translate-y-0.5"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <GameCardEmblem gameType={game.id} />
                  <span
                    className="rounded-md border px-2 py-1 text-[11px] font-semibold tabular-nums whitespace-nowrap"
                    style={{
                      borderColor: `${game.accentColor}44`,
                      color: game.accentColor,
                      backgroundColor: `${game.accentColor}14`,
                    }}
                  >
                    {game.badgeKo}
                  </span>
                </div>

                <h2 className="mt-3.5 text-xl font-bold text-white tracking-tight">
                  {game.titleKo}
                </h2>
                <div className="text-[11px] font-semibold tracking-wider uppercase text-[#8D9C94]">
                  {game.subtitleEn}
                </div>
                <p className="mt-2.5 text-xs sm:text-sm leading-relaxed text-[#BCC7C1]">
                  {game.descriptionKo}
                </p>
              </div>

              <div className="mt-5 grid grid-cols-2 gap-2 pt-3 border-t border-white/10">
                <button
                  type="button"
                  data-start={game.id === 'holdem' ? 'true' : undefined}
                  data-quick-game={game.id}
                  onClick={() => onQuickStartGame(game.id)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#D4AF37] px-3 py-2.5 text-xs font-bold text-[#09120E] shadow-md hover:bg-[#E2BE4C] active:scale-95 transition-all whitespace-nowrap"
                >
                  <Play className="h-3.5 w-3.5 fill-current" />
                  <span>AI 바로 시작</span>
                </button>

                <button
                  type="button"
                  data-create-game={game.id}
                  onClick={() => onCreateGameRoom(game.id)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-[#12241C] px-3 py-2.5 text-xs font-semibold text-[#F5E0A3] hover:border-[#D4AF37]/50 hover:bg-[#193327] active:scale-95 transition-all whitespace-nowrap"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>친구 방 만들기</span>
                </button>
              </div>
            </article>
          ))}
        </div>
      </section>

      <footer className="relative z-10 mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-2 px-5 pb-5 sm:px-10 text-xs text-[#7D8C84]">
        <span className="inline-flex items-center gap-1.5">
          <Users className="h-3.5 w-3.5 text-[#D4AF37]" />
          <span>친구와 AI 혼합 방 실시간 지원</span>
        </span>
        <span>캐치마인드 · 인디언포커 · 스컬킹 · 블랙잭 · 원카드 · 라이어게임 · 부루마블 · 홀덤 · 섯다 · 고스톱 · 야추 · 달무티 · 렉시오</span>
      </footer>
    </main>
  );
};
