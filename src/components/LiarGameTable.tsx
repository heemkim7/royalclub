import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Bot,
  CheckCircle2,
  Eye,
  EyeOff,
  MessageSquare,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  Settings,
  Siren,
  UserPlus,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { LiarGameSnapshot } from '../games/snapshotTypes';
import type { SeatReaction } from '../poker/types';
import { pokerSound } from '../utils/sound';
import { SideRankingsPanel } from './SideRankingsPanel';
import { ImpactBurst } from './TactileEffects';

interface LiarGameTableProps {
  snapshot: LiarGameSnapshot;
  reactions: Record<number, SeatReaction>;
  muted: boolean;
  onToggleMuted: () => void;
  onOpenRankings: () => void;
  onOpenSettings: () => void;
  onWordChecked: () => void;
  onSubmitHint: (hint: string) => void;
  onVote: (targetSeatIndex: number) => void;
  onGuess: (guess: string) => void;
  onSitDown: (seatIndex: number) => void;
  onAddBot: (seatIndex?: number) => void;
  onRemoveBot: (seatIndex: number) => void;
  onStartGame: () => void;
  onNextHand: () => void;
  onRebuy: () => void;
  onSendChat: (text: string) => void;
  onSendReaction: (text: string) => void;
}

const QUICK_REACTIONS = ['🕵️ 딱 걸렸다!', '🤫 난 시민인데?', '🤨 힌트가 너무 애매해', '😱 반전 소름'];

const QUICK_HINT_CHIPS = [
  '일상에서 생각보다 자주 떠올라요.',
  '특유의 분위기나 모양이 확실합니다.',
  '호불호가 살짝 갈릴 수도 있어요.',
];

export const LiarGameTable: React.FC<LiarGameTableProps> = ({
  snapshot,
  reactions,
  muted,
  onToggleMuted,
  onOpenRankings,
  onOpenSettings,
  onWordChecked,
  onSubmitHint,
  onVote,
  onGuess,
  onSitDown,
  onAddBot,
  onRemoveBot,
  onStartGame,
  onNextHand,
  onRebuy,
  onSendChat,
  onSendReaction,
}) => {
  const [peeked, setPeeked] = useState(false);
  const [hintInput, setHintInput] = useState('');
  const [guessInput, setGuessInput] = useState('');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<'chat' | 'log'>('chat');
  const [chatText, setChatText] = useState('');
  const [burstCue, setBurstCue] = useState<{
    key: number;
    label: string;
    tone: 'gold' | 'emerald' | 'crimson' | 'orange';
    heavy?: boolean;
  } | null>(null);
  const lastSoundSeqRef = useRef<number>(0);

  useEffect(() => {
    setPeeked(false);
    setHintInput('');
    setGuessInput('');
  }, [snapshot.handNumber]);

  useEffect(() => {
    const ev = snapshot.lastSoundEvent;
    if (!ev || ev.seq <= lastSoundSeqRef.current) return;
    lastSoundSeqRef.current = ev.seq;

    if (ev.kind === 'deal') {
      pokerSound.playCardDeal(0);
    } else if (ev.kind === 'peek') {
      pokerSound.playCardFlip(0);
    } else if (ev.kind === 'hint') {
      pokerSound.playCheck();
    } else if (ev.kind === 'vote') {
      pokerSound.playTileSelect();
    } else if (ev.kind === 'siren') {
      pokerSound.playLiarSiren();
      setBurstCue({ key: ev.seq, label: '라이어 검거!! 🚨', tone: 'crimson', heavy: true });
    } else if (ev.kind === 'liar_win') {
      pokerSound.playWinFanfare();
      setBurstCue({ key: ev.seq, label: '라이어 역전승!!', tone: 'orange', heavy: true });
    } else if (ev.kind === 'citizen_win') {
      pokerSound.playScoreChime(true);
      setBurstCue({ key: ev.seq, label: '시민 팀 승리!', tone: 'emerald', heavy: true });
    }
  }, [snapshot.lastSoundEvent]);

  const isHost = snapshot.hostId === snapshot.youPlayerId;
  const mySeat = snapshot.youSeatIndex >= 0 ? snapshot.seats[snapshot.youSeatIndex] : null;
  const activeSeatsCount = useMemo(() => snapshot.seats.filter(Boolean).length, [snapshot.seats]);

  const isMyHintTurn =
    snapshot.phase === 'HINTING' &&
    snapshot.youSeatIndex >= 0 &&
    snapshot.currentTurnIndex === snapshot.youSeatIndex;

  const canVote =
    snapshot.phase === 'VOTING' &&
    Boolean(mySeat && mySeat.inRound && mySeat.votedTargetIndex === null);

  const isCaughtLiar =
    snapshot.phase === 'LIAR_GUESS' &&
    snapshot.youSeatIndex >= 0 &&
    snapshot.liarSeatIndex === snapshot.youSeatIndex;

  const phaseLabelKo =
    snapshot.phase === 'WAITING'
      ? '대기 중'
      : snapshot.phase === 'WORD_CHECK'
        ? '1단계 · 비밀 제시어 확인'
        : snapshot.phase === 'HINTING'
          ? '2단계 · 힌트 발언'
          : snapshot.phase === 'VOTING'
            ? '3단계 · 라이어 지목 투표'
            : snapshot.phase === 'LIAR_GUESS'
              ? '4단계 · 라이어 최후 반격'
              : '정체 공개 및 정산';

  const handleSubmitHintForm = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = hintInput.trim();
    if (!clean) return;
    onSubmitHint(clean);
    setHintInput('');
  };

  const handleSubmitGuessForm = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = guessInput.trim();
    if (!clean) return;
    onGuess(clean);
    setGuessInput('');
  };

  const handleChatSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = chatText.trim();
    if (!clean) return;
    onSendChat(clean);
    setChatText('');
  };

  return (
    <div className="relative flex h-[100dvh] w-full overflow-hidden bg-[#0B090C] text-[#F5F2EB] select-none">
      <div className="relative flex flex-1 min-w-0 flex-col justify-between overflow-hidden">
        {/* Noir Detective Backdrop */}
        <div className="pointer-events-none absolute inset-0">
          <img
            src="/src/assets/images/liar_game_stage_1797466304608.jpg"
            alt="라이어 게임 심문실"
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover object-center opacity-45"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#0C090E]/88 via-[#120E16]/68 to-[#09070B]/96" />
        </div>

        {/* Top Bar */}
        <header className="relative z-20 flex items-center justify-between gap-2 border-b border-amber-400/20 bg-[#120E14]/88 px-3 py-2 sm:px-5 backdrop-blur-md">
          <div className="flex items-center gap-2 min-w-0">
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/45 bg-amber-950/60 px-2.5 py-1 text-xs font-extrabold text-amber-200 whitespace-nowrap">
              <Search className="h-3.5 w-3.5" />
              <span>라이어 게임</span>
            </span>
            <div className="min-w-0">
              <div className="truncate text-xs sm:text-sm font-bold text-white">{snapshot.roomName}</div>
              <div className="text-[10px] sm:text-[11px] text-[#9AA8A0] tabular-nums truncate">
                방 #{snapshot.roomId} · R{snapshot.handNumber} · 상금 {snapshot.pot.toLocaleString()}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {isHost && (snapshot.phase === 'WAITING' || snapshot.phase === 'ROUND_END') && (
              <button
                type="button"
                onClick={snapshot.phase === 'WAITING' ? onStartGame : onNextHand}
                disabled={activeSeatsCount < 3}
                className="inline-flex items-center gap-1 rounded-lg bg-[#D4AF37] px-3 py-1.5 text-xs font-extrabold text-[#09120E] hover:bg-[#E2BE4C] disabled:opacity-45 whitespace-nowrap shadow-md"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                <span>{snapshot.phase === 'WAITING' ? '게임 시작' : '다음 라운드'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setDrawerOpen((v) => !v)}
              aria-label="채팅 및 로그"
              className="rounded-lg border border-white/15 bg-[#1B1520] p-2 text-[#D4DDD8]"
            >
              <MessageSquare className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onOpenRankings}
              aria-label="라이어 게임 규칙 보기"
              className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-[#1B1520] px-2.5 py-2 text-xs font-semibold text-[#F5E0A3]"
            >
              <BookOpen className="h-4 w-4" />
              <span className="hidden sm:inline">규칙</span>
            </button>
            <button
              type="button"
              onClick={onToggleMuted}
              aria-label={muted ? '소리 켜기' : '음소거'}
              className="rounded-lg border border-white/15 bg-[#1B1520] p-2 text-[#D4DDD8]"
            >
              {muted ? <VolumeX className="h-4 w-4 text-rose-400" /> : <Volume2 className="h-4 w-4 text-[#D4AF37]" />}
            </button>
            <button
              type="button"
              onClick={onOpenSettings}
              aria-label="테이블 설정"
              className="rounded-lg border border-white/15 bg-[#1B1520] p-2 text-[#D4DDD8]"
            >
              <Settings className="h-4 w-4" />
            </button>
          </div>
        </header>

        {/* Stage Content */}
        <main className="relative z-10 flex flex-1 flex-col items-center justify-between overflow-y-auto px-3 py-3 sm:px-6 sm:py-4">
          {/* Category & Phase Header */}
          <div className="flex w-full max-w-4xl flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-400/25 bg-[#151118]/90 px-4 py-2.5 shadow-lg">
            <div className="flex items-center gap-2">
              <span className="rounded-md bg-amber-500/20 border border-amber-400/40 px-2.5 py-0.5 text-xs font-extrabold text-amber-200">
                주제: {snapshot.categoryNameKo || '대기 중'}
              </span>
              <span className="text-xs font-bold text-[#E6EDE9]">{phaseLabelKo}</span>
            </div>
            {snapshot.lastEventBanner && (
              <span className="text-xs font-semibold text-[#F5E0A3]">{snapshot.lastEventBanner}</span>
            )}
          </div>

          {/* Center Dramatic Spotlight Card */}
          <section
            aria-label="중앙 무대"
            className="relative my-3 flex w-full max-w-2xl flex-col items-center rounded-2xl border border-amber-400/35 bg-[#16121A]/90 p-4 sm:p-5 text-center shadow-2xl"
          >
            {burstCue && (
              <ImpactBurst
                burstKey={burstCue.key}
                label={burstCue.label}
                tone={burstCue.tone}
                heavy={burstCue.heavy}
              />
            )}

            {snapshot.phase === 'WAITING' && (
              <div className="py-4">
                <h2 className="text-lg font-extrabold text-[#F5E0A3]">용의자 3~8명이 모이면 시작하세요!</h2>
                <p className="mt-1 text-xs text-[#BCC7C1]">
                  시민은 공통 제시어를 받고, 라이어 1명만 제시어를 모른 채 연기합니다.
                </p>
              </div>
            )}

            {snapshot.phase === 'WORD_CHECK' && mySeat && (
              <div className="w-full max-w-md space-y-3">
                <div className="text-xs font-bold text-amber-200">
                  비밀 역할 카드를 눌러 정체와 제시어를 확인하세요!
                </div>
                <button
                  type="button"
                  data-liar-peek="true"
                  onClick={() => {
                    pokerSound.playCardFlip(0);
                    setPeeked((v) => !v);
                  }}
                  className={`w-full rounded-2xl border-2 p-5 transition-all active:scale-[0.98] ${
                    !peeked
                      ? 'border-[#D4AF37]/60 bg-gradient-to-b from-[#241B29] to-[#130E17] hover:border-[#F5E0A3]'
                      : snapshot.youAreLiar
                        ? 'border-rose-400 bg-gradient-to-b from-[#3A111A] to-[#1B090D]'
                        : 'border-emerald-400 bg-gradient-to-b from-[#0E2C20] to-[#081711]'
                  }`}
                >
                  {!peeked ? (
                    <div className="flex flex-col items-center gap-2 py-2">
                      <Eye className="h-7 w-7 text-[#F5E0A3]" />
                      <span className="text-base font-extrabold text-white">비밀 카드 뒤집어 보기</span>
                      <span className="text-[11px] text-[#9AA8A0]">주변 사람이 못 보게 살짝 확인하세요</span>
                    </div>
                  ) : snapshot.youAreLiar ? (
                    <div className="space-y-1 py-1">
                      <div className="inline-flex items-center gap-1 rounded bg-rose-500/30 px-2.5 py-0.5 text-xs font-black text-rose-200">
                        <Siren className="h-3.5 w-3.5" />
                        <span>당신은 라이어(LIAR)입니다!</span>
                      </div>
                      <div className="text-sm font-bold text-white mt-2">
                        주제 [{snapshot.categoryNameKo}] 관련 자연스러운 힌트로 위장하세요!
                      </div>
                      <div className="flex items-center justify-center gap-1 text-[11px] text-rose-200/80 pt-1">
                        <EyeOff className="h-3.5 w-3.5" />
                        <span>다시 탭하면 가려집니다</span>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-1 py-1">
                      <div className="text-xs font-bold text-emerald-300">당신은 선량한 시민입니다 · 제시어</div>
                      <div className="text-2xl sm:text-3xl font-black tracking-wide text-[#FFF4D2]">
                        {snapshot.yourSecretWord}
                      </div>
                      <div className="text-[11px] text-emerald-200/85">
                        라이어에게 너무 들키지 않게 센스 있는 힌트를 말하세요!
                      </div>
                    </div>
                  )}
                </button>

                {!mySeat.checkedWord ? (
                  <button
                    type="button"
                    data-liar-confirm-word="true"
                    onClick={() => {
                      pokerSound.playTileSelect();
                      onWordChecked();
                    }}
                    className="min-h-[44px] w-full rounded-xl bg-[#D4AF37] px-5 py-2.5 text-sm font-extrabold text-[#09120E] shadow-lg hover:bg-[#E2BE4C]"
                  >
                    확인 완료 (힌트 단계로)
                  </button>
                ) : (
                  <div className="text-xs font-bold text-emerald-300">확인 완료! 다른 참가자를 기다리는 중...</div>
                )}
              </div>
            )}

            {snapshot.phase === 'HINTING' && (
              <div className="w-full space-y-3">
                <div className="flex flex-wrap items-center justify-center gap-2 text-xs">
                  <span className="rounded bg-white/10 px-2.5 py-1 font-bold text-white">
                    {snapshot.youAreLiar
                      ? '내 정체: 라이어 (LIAR)'
                      : `내 제시어: ${snapshot.yourSecretWord ?? '-'}`}
                  </span>
                  <span className="text-amber-200 font-bold">
                    {isMyHintTurn
                      ? '지금 당신이 힌트를 말할 차례입니다!'
                      : `${snapshot.seats[snapshot.currentTurnIndex]?.name ?? ''}님이 힌트 작성 중...`}
                  </span>
                </div>

                {isMyHintTurn && (
                  <div className="space-y-2">
                    <form onSubmit={handleSubmitHintForm} className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        maxLength={60}
                        value={hintInput}
                        onChange={(e) => setHintInput(e.target.value)}
                        placeholder="제시어에 대한 한 줄 힌트를 입력하세요..."
                        className="flex-1 rounded-xl border border-amber-400/40 bg-[#0D0A10] px-3.5 py-2.5 text-sm text-white focus:border-[#F5E0A3] focus:outline-none"
                      />
                      <button
                        type="submit"
                        data-liar-submit-hint="true"
                        className="min-h-[44px] rounded-xl bg-[#D4AF37] px-5 py-2.5 text-sm font-extrabold text-[#09120E] hover:bg-[#E2BE4C] whitespace-nowrap"
                      >
                        힌트 발언
                      </button>
                    </form>
                    <div className="flex flex-wrap justify-center gap-1.5">
                      {QUICK_HINT_CHIPS.map((sample) => (
                        <button
                          key={sample}
                          type="button"
                          onClick={() => onSubmitHint(sample)}
                          className="rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-[11px] text-[#D4DDD8] hover:border-amber-400/50"
                        >
                          빠른 힌트: {sample}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {snapshot.phase === 'VOTING' && (
              <div className="py-2 space-y-1.5">
                <h2 className="text-base sm:text-lg font-extrabold text-rose-200">
                  {canVote
                    ? '아래 용의자 카드에서 라이어로 의심되는 사람을 지목하세요!'
                    : '투표를 완료했습니다. 다른 참가자의 투표를 집계 중입니다...'}
                </h2>
                <p className="text-xs text-[#BCC7C1]">가장 많은 표를 받은 사람이 심문대에 오릅니다.</p>
              </div>
            )}

            {snapshot.phase === 'LIAR_GUESS' && (
              <div className="w-full space-y-3">
                <div className="inline-flex items-center gap-1.5 rounded-full border border-rose-400 bg-rose-600/30 px-3 py-1 text-xs font-black text-rose-100">
                  <Siren className="h-4 w-4" />
                  <span>
                    {snapshot.liarSeatIndex !== null
                      ? `${snapshot.seats[snapshot.liarSeatIndex]?.name ?? ''}님이 라이어로 검거되었습니다!`
                      : '라이어 검거!'}
                  </span>
                </div>
                {isCaughtLiar ? (
                  <div className="space-y-2.5">
                    <p className="text-xs sm:text-sm font-bold text-[#F5E0A3]">
                      최후의 반격! 시민들의 제시어를 정확히 맞히면 단독 역전승합니다!
                    </p>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {snapshot.candidateWords.map((w) => (
                        <button
                          key={w}
                          type="button"
                          onClick={() => onGuess(w)}
                          className="min-h-[42px] rounded-xl border border-amber-400/50 bg-[#251A10] px-3 py-2 text-xs sm:text-sm font-bold text-[#FFF4D2] hover:bg-amber-500/25"
                        >
                          {w}
                        </button>
                      ))}
                    </div>
                    <form onSubmit={handleSubmitGuessForm} className="flex gap-2">
                      <input
                        type="text"
                        value={guessInput}
                        onChange={(e) => setGuessInput(e.target.value)}
                        placeholder="직접 정답 입력..."
                        className="flex-1 rounded-xl border border-white/15 bg-black/50 px-3 py-2 text-xs text-white focus:border-[#D4AF37] focus:outline-none"
                      />
                      <button
                        type="submit"
                        className="rounded-xl bg-rose-500 px-4 py-2 text-xs font-extrabold text-white"
                      >
                        정답 외치기
                      </button>
                    </form>
                  </div>
                ) : (
                  <p className="text-xs text-[#C4CEC8]">검거된 라이어가 마지막 제시어 추리를 진행 중입니다...</p>
                )}
              </div>
            )}

            {snapshot.phase === 'ROUND_END' && (
              <div className="space-y-2 py-2">
                <div
                  className={`inline-block rounded-lg border px-3 py-1 text-sm font-black ${
                    snapshot.liarWon
                      ? 'border-rose-400 bg-rose-500/25 text-rose-100'
                      : 'border-emerald-400 bg-emerald-500/25 text-emerald-100'
                  }`}
                >
                  {snapshot.liarWon ? '🎭 라이어 팀 승리!' : '🕵️ 시민 팀 승리!'}
                </div>
                <div className="text-base font-extrabold text-[#FFF4D2]">
                  실제 제시어: <span className="underline decoration-[#D4AF37]">{snapshot.revealedSecretWord}</span>
                </div>
                {snapshot.liarGuessWord && (
                  <div className="text-xs text-[#C4CEC8]">
                    라이어의 마지막 추리: <strong className="text-white">{snapshot.liarGuessWord}</strong>
                  </div>
                )}
              </div>
            )}
          </section>

          {/* Suspect Cards Grid */}
          <section
            aria-label="참가자 힌트 및 투표 보드"
            className="grid w-full max-w-5xl grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4"
          >
            {snapshot.seats.map((seat, idx) => {
              if (!seat) {
                return (
                  <div
                    key={`lg-empty-${idx}`}
                    className="flex min-h-[108px] flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-white/15 bg-black/35 p-3"
                  >
                    <span className="text-xs text-[#8D9C94]">용의자 석 #{idx + 1}</span>
                    <div className="flex gap-1.5">
                      {snapshot.youSeatIndex < 0 && (
                        <button
                          type="button"
                          onClick={() => onSitDown(idx)}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#D4AF37] px-2.5 py-1 text-xs font-bold text-[#09120E]"
                        >
                          <UserPlus className="h-3 w-3" />
                          <span>앉기</span>
                        </button>
                      )}
                      {isHost && (
                        <button
                          type="button"
                          onClick={() => onAddBot(idx)}
                          className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-xs text-white"
                        >
                          <Bot className="h-3 w-3" />
                          <span>AI</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              }

              const isMe = idx === snapshot.youSeatIndex;
              const isRevealedLiar = seat.isLiar === true;
              const iVotedThis = mySeat?.votedTargetIndex === idx;

              return (
                <div
                  key={seat.playerId}
                  className={`relative flex flex-col justify-between rounded-xl border p-3 transition-all ${
                    isRevealedLiar
                      ? 'border-rose-400 bg-rose-950/75 ring-2 ring-rose-400/70'
                      : seat.isTurn
                        ? 'border-[#F5E0A3] bg-[#241B14]/90 ring-2 ring-[#D4AF37]/70'
                        : isMe
                          ? 'border-emerald-400/50 bg-[#0E1E17]/88'
                          : 'border-white/12 bg-[#16111B]/85'
                  }`}
                >
                  {reactions[idx] && (
                    <div className="pointer-events-none absolute -top-2.5 right-2 z-30 rounded-full border border-[#D4AF37]/60 bg-[#1B1206] px-2 py-0.5 text-[10px] font-bold text-[#FFF4D2]">
                      {reactions[idx].text}
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="truncate text-xs sm:text-sm font-bold text-white">
                        {seat.name}
                        {isMe ? ' (나)' : ''}
                      </span>
                      {isRevealedLiar && (
                        <span className="rounded bg-rose-500 px-1.5 py-0.5 text-[9px] font-black text-white">
                          LIAR
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="font-mono-num text-xs font-bold text-[#F5E0A3]">
                        {seat.chips.toLocaleString()}
                      </span>
                      {isHost && seat.isBot && snapshot.phase === 'WAITING' && (
                        <button
                          type="button"
                          onClick={() => onRemoveBot(idx)}
                          aria-label={`${seat.name} 제거`}
                          className="text-[#9AA8A0] hover:text-rose-300"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Clue Speech Bubble */}
                  <div className="my-2 min-h-[44px] rounded-lg border border-white/10 bg-black/40 p-2 text-xs leading-snug text-[#E6EDE9]">
                    {seat.hintText ? (
                      <span>“{seat.hintText}”</span>
                    ) : snapshot.phase === 'WORD_CHECK' ? (
                      <span className="inline-flex items-center gap-1 text-[#9AA8A0]">
                        {seat.checkedWord ? (
                          <>
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                            <span className="text-emerald-300">제시어 확인 완료</span>
                          </>
                        ) : (
                          '역할 확인 중...'
                        )}
                      </span>
                    ) : (
                      <span className="text-[#7D8C84]">발언 대기 중</span>
                    )}
                  </div>

                  {/* Vote Bar / Outcome Delta */}
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="text-[#9AA8A0]">
                      득표: <strong className="text-white">{seat.votesReceived}표</strong>
                    </span>
                    {canVote && !isMe ? (
                      <button
                        type="button"
                        data-liar-vote={idx}
                        onClick={() => onVote(idx)}
                        className="min-h-[34px] rounded-lg bg-rose-600 px-3 py-1 text-xs font-extrabold text-white hover:bg-rose-500 active:scale-95"
                      >
                        라이어 지목
                      </button>
                    ) : iVotedThis ? (
                      <span className="rounded bg-rose-500/25 px-2 py-0.5 font-bold text-rose-200">내가 지목함</span>
                    ) : snapshot.phase === 'ROUND_END' && seat.inRound ? (
                      <span
                        className={`font-mono-num font-extrabold ${
                          seat.chipDelta > 0
                            ? 'text-emerald-300'
                            : seat.chipDelta < 0
                              ? 'text-rose-300'
                              : 'text-[#C4CEC8]'
                        }`}
                      >
                        {seat.chipDelta >= 0 ? `+${seat.chipDelta.toLocaleString()}` : seat.chipDelta.toLocaleString()}
                      </span>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </section>
        </main>

        {/* Footer */}
        <footer className="relative z-20 flex flex-wrap items-center justify-between gap-2 border-t border-amber-400/20 bg-[#120E14]/94 px-3 py-2 sm:px-5 backdrop-blur-md">
          {snapshot.paused ? (
            <div className="flex w-full items-center justify-center gap-2 py-1 text-xs font-bold text-amber-200">
              <Pause className="h-4 w-4" />
              <span>일시정지 중</span>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-1.5">
                {QUICK_REACTIONS.map((txt) => (
                  <button
                    key={txt}
                    type="button"
                    onClick={() => onSendReaction(txt)}
                    className="rounded-lg border border-white/12 bg-[#1D1623] px-2.5 py-1.5 text-[11px] font-semibold text-[#D4DDD8] hover:border-amber-400/45"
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
                {isHost && (snapshot.phase === 'WAITING' || snapshot.phase === 'ROUND_END') && (
                  <button
                    type="button"
                    onClick={snapshot.phase === 'WAITING' ? onStartGame : onNextHand}
                    disabled={activeSeatsCount < 3}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#D4AF37] px-3.5 py-2 text-xs font-extrabold text-[#09120E] disabled:opacity-45"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>{snapshot.phase === 'WAITING' ? '게임 시작' : '다음 라운드'}</span>
                  </button>
                )}
              </div>
            </>
          )}
        </footer>

        {drawerOpen && (
          <aside className="absolute right-0 top-12 bottom-14 z-30 flex w-72 sm:w-80 flex-col border-l border-amber-400/30 bg-[#140F17]/96 shadow-2xl backdrop-blur-md">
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
                  placeholder="심리전 채팅 입력..."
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

      <SideRankingsPanel
        gameType="liar_game"
        currentHandHint={snapshot.categoryNameKo ? `주제: ${snapshot.categoryNameKo}` : null}
        variant="crimson"
      />
    </div>
  );
};
