import React, { useEffect } from 'react';
import { DoorOpen, Play, Plus, Users } from 'lucide-react';

interface TitleScreenProps {
  nickname: string;
  onNicknameChange: (value: string) => void;
  onOpenCreate: () => void;
  onOpenJoin: () => void;
  onQuickStart: () => void;
  connected: boolean;
  pendingRoomCode: string | null;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  nickname,
  onNicknameChange,
  onOpenCreate,
  onOpenJoin,
  onQuickStart,
  connected,
  pendingRoomCode,
}) => {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
        return;
      }
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onQuickStart();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onQuickStart]);

  return (
    <main className="relative flex min-h-[100dvh] w-full flex-col justify-between overflow-hidden bg-[#07110d] text-[#F5F2EB]">
      {/* Atmospheric Club Backdrop */}
      <div className="pointer-events-none absolute inset-0">
        <img
          src="/src/assets/images/poker_club_bg_1796956586292.jpg"
          alt="프라이빗 포커 클럽 배경"
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover object-center opacity-55"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#07110d]/90 via-[#07110d]/60 to-[#07110d]/95" />
        <div className="absolute inset-0 bg-gradient-to-r from-[#07110d]/95 via-[#07110d]/55 to-transparent" />
      </div>

      {/* Top minimal club status line (no SaaS nav chrome) */}
      <div className="relative z-10 flex items-center justify-between px-6 pt-6 sm:px-12">
        <div className="flex items-center gap-2.5">
          <svg viewBox="0 0 32 32" className="h-7 w-7 text-[#D4AF37]" aria-hidden="true">
            <circle cx="16" cy="16" r="14.5" fill="none" stroke="currentColor" strokeWidth="1.4" />
            <path
              d="M16 7C13 11 9.5 13.5 9.5 17a3.8 3.8 0 0 0 5.7 3.2c-.1 1.4-.6 2.6-1.7 3.8h5c-1.1-1.2-1.6-2.4-1.7-3.8A3.8 3.8 0 0 0 22.5 17C22.5 13.5 19 11 16 7Z"
              fill="currentColor"
            />
          </svg>
          <span className="font-display text-sm tracking-[0.22em] text-[#E6C973] uppercase whitespace-nowrap">
            Royal Club
          </span>
        </div>

        <div className="text-xs text-[#A3B1AA] whitespace-nowrap">
          {connected ? '실시간 서버 연결됨' : '서버 연결 중...'}
        </div>
      </div>

      {/* Main Focal Area anchored in calm dark negative space */}
      <section className="relative z-10 mx-auto flex w-full max-w-6xl flex-1 items-center px-6 py-8 sm:px-12">
        <div className="w-full max-w-lg">
          {/* Custom SVG Title Emblem */}
          <div className="mb-5 flex items-center gap-3">
            <svg viewBox="0 0 64 40" className="h-10 w-16 text-[#D4AF37]" aria-hidden="true">
              <rect x="2" y="4" width="22" height="32" rx="3" fill="#13251D" stroke="currentColor" strokeWidth="1.5" transform="rotate(-8 13 20)" />
              <rect x="24" y="4" width="22" height="32" rx="3" fill="#1A3327" stroke="currentColor" strokeWidth="1.5" transform="rotate(8 35 20)" />
              <path d="M13 15L16.5 20L13 25L9.5 20Z" fill="#D4AF37" transform="rotate(-8 13 20)" />
              <path d="M35 15C33 17.5 31 19 31 21a2.3 2.3 0 0 0 3.5 1.9l-.5 2.1h2l-.5-2.1A2.3 2.3 0 0 0 39 21c0-2-2-3.5-4-6Z" fill="#F5E0A3" transform="rotate(8 35 20)" />
            </svg>
            <div className="h-px flex-1 bg-gradient-to-r from-[#D4AF37]/50 to-transparent" />
          </div>

          <h1 className="font-display text-4xl font-bold tracking-tight text-[#F8F5EC] sm:text-5xl text-balance">
            로열 클럽 홀덤
          </h1>
          <p className="mt-3 text-base leading-relaxed text-[#C4CEC8] max-w-md">
            친구들과 방 코드를 공유해 바로 한 판 즐기는 실시간 노리밋 텍사스 홀덤.
          </p>

          {pendingRoomCode && (
            <div className="mt-4 rounded-lg border border-[#D4AF37]/40 bg-[#13251D]/90 px-4 py-2.5 text-sm text-[#F5E0A3]">
              초대받은 방 코드 <strong className="font-mono-num tracking-wider">{pendingRoomCode}</strong> 가 감지되었습니다. 닉네임을 입력하고 바로 입장하세요.
            </div>
          )}

          {/* Nickname input */}
          <div className="mt-7">
            <label htmlFor="nickname-input" className="block text-xs font-medium text-[#A3B1AA] mb-2">
              테이블에서 사용할 닉네임
            </label>
            <input
              id="nickname-input"
              type="text"
              maxLength={16}
              value={nickname}
              onChange={(e) => onNicknameChange(e.target.value)}
              placeholder="닉네임을 입력하세요 (예: 지훈)"
              className="w-full rounded-lg border border-white/15 bg-[#0D1A14]/95 px-4 py-3 text-base text-[#F5F2EB] placeholder-[#6B7A72] focus:border-[#D4AF37] focus:outline-none focus:ring-2 focus:ring-[#D4AF37]/25"
            />
          </div>

          {/* Primary Actions (max 3 clear actions) */}
          <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={onOpenCreate}
              className="flex items-center justify-center gap-2 rounded-lg bg-[#D4AF37] px-5 py-3.5 text-sm font-bold text-[#09120E] shadow-[0_6px_20px_rgba(212,175,55,0.28)] transition-colors hover:bg-[#E2BE4C] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5E0A3] whitespace-nowrap"
            >
              <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>친구 방 만들기</span>
            </button>

            <button
              type="button"
              onClick={onOpenJoin}
              className="flex items-center justify-center gap-2 rounded-lg border border-[#D4AF37]/45 bg-[#11221B]/90 px-5 py-3.5 text-sm font-semibold text-[#F5E0A3] transition-colors hover:bg-[#183026] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37] whitespace-nowrap"
            >
              <DoorOpen className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>방 코드로 입장</span>
            </button>
          </div>

          <button
            type="button"
            data-start="true"
            onClick={onQuickStart}
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg border border-white/15 bg-[#0C1712]/90 px-5 py-3 text-sm font-medium text-[#E2E6E3] transition-colors hover:border-white/30 hover:bg-[#14251D] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37] whitespace-nowrap"
          >
            <Play className="h-4 w-4 text-[#10B981] shrink-0" aria-hidden="true" />
            <span>빠른 연습 테이블 시작 (AI 5인)</span>
          </button>

          <div className="mt-6 flex items-center gap-4 text-xs text-[#8D9C94]">
            <span className="inline-flex items-center gap-1.5">
              <Users className="h-3.5 w-3.5 text-[#D4AF37]" aria-hidden="true" />
              <span>최대 9인 실시간 멀티플레이</span>
            </span>
            <span aria-hidden="true">·</span>
            <span>사이드팟 / 족보 자동 판정</span>
            <span aria-hidden="true">·</span>
            <span>모바일 · PC 완벽 지원</span>
          </div>
        </div>
      </section>

      {/* Bottom flat borderless control hint */}
      <footer className="relative z-10 px-6 pb-5 sm:px-12 text-xs text-[#7D8C84]">
        <span>Enter / Space 빠른 연습 시작</span>
        <span className="mx-2" aria-hidden="true">·</span>
        <span>F 폴드</span>
        <span className="mx-2" aria-hidden="true">·</span>
        <span>C 체크 / 콜</span>
        <span className="mx-2" aria-hidden="true">·</span>
        <span>R 레이즈</span>
      </footer>
    </main>
  );
};
