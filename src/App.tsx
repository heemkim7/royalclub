import { useCallback, useEffect, useRef, useState } from 'react';
import { BlackjackTable } from './components/BlackjackTable';
import { BlueMarbleTable } from './components/BlueMarbleTable';
import { GameSelectScreen } from './components/GameSelectScreen';
import { GostopTable } from './components/GostopTable';
import { LexioTable } from './components/LexioTable';
import { LiarGameTable } from './components/LiarGameTable';
import { LiarsDiceTable } from './components/LiarsDiceTable';
import { OneCardTable } from './components/OneCardTable';
import { PokerTable } from './components/PokerTable';
import { PresidentTable } from './components/PresidentTable';
import {
  CreateRoomModal,
  HandRankingsModal,
  JoinRoomModal,
  SettingsModal,
} from './components/RoomModals';
import { CatchMindTable } from './components/CatchMindTable';
import { IndianPokerTable } from './components/IndianPokerTable';
import { SeotdaTable } from './components/SeotdaTable';
import { SevenPokerTable } from './components/SevenPokerTable';
import { SkullKingTable } from './components/SkullKingTable';
import { YachtDiceTable } from './components/YachtDiceTable';
import { Holdem3DMode } from './components/holdem3d/Holdem3DMode';
import type { GameType } from './games/registry';
import type { CreateRoomPayload, HoldemSnapshot } from './games/snapshotTypes';
import { readHoldem3DMode, writeHoldem3DMode } from './holdem3d/modeStorage';
import { getSavedNickname, usePokerSocket } from './hooks/usePokerSocket';
import { useAutoPlay } from './hooks/useAutoPlay';
import { FxProvider } from './utils/fxSettings';
import { pokerSound } from './utils/sound';

export default function App() {
  const {
    connected,
    reconnecting,
    reconnectNow,
    snapshot,
    errorMessage,
    clearError,
    reactions,
    lastThrow,
    createRoom,
    quickPractice,
    joinRoom,
    leaveRoom,
    sendAction,
    keepAlive,
    sendSevenChoice,
    sendSeotdaPick2,
    sendGostopPlay,
    sendGostopChooseFloor,
    sendGostopDecision,
    sendLiarsBid,
    sendLiarsChallenge,
    sendLiarsSpotOn,
    sendYachtHold,
    sendYachtRoll,
    sendYachtSelect,
    sendPresidentPlay,
    sendPresidentPass,
    sendLexioPlay,
    sendLexioPass,
    sendBlackjackBet,
    sendBlackjackAction,
    sendOneCardPlay,
    sendOneCardDraw,
    sendOneCardSuit,
    sendOneCardCall,
    sendLiarWordChecked,
    sendLiarHint,
    sendLiarVote,
    sendLiarGuess,
    sendMarbleRoll,
    sendMarbleBuy,
    sendMarbleKeyOk,
    sendMarbleTravel,
    sendSkullKingBid,
    sendSkullKingPlay,
    sendCatchMindWord,
    sendCatchMindDraw,
    sendCatchMindGuess,
    sendCatchMindSkip,
    subscribeCatchMindDraw,
    sitDown,
    addBot,
    removeBot,
    startGame,
    nextHand,
    togglePause,
    rebuy,
    grantChips,
    revealCards,
    sendChat,
    sendReaction,
    sendThrowProp,
  } = usePokerSocket();

  const [nickname, setNickname] = useState<string>(() => getSavedNickname());
  const [selectedCreateGame, setSelectedCreateGame] = useState<GameType>('holdem');
  const [createOpen, setCreateOpen] = useState(false);
  const [joinOpen, setJoinOpen] = useState(false);
  const [rankingsOpen, setRankingsOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [fourColor, setFourColor] = useState(false);
  const [muted, setMuted] = useState(false);
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [autoPlay, setAutoPlay] = useState(false);
  const [pendingRoomCode, setPendingRoomCode] = useState<string | null>(null);
  const [holdem3dOpen, setHoldem3dOpen] = useState<boolean>(() => readHoldem3DMode());
  const autostartTriggeredRef = useRef(false);

  // Reset autoPlay when leaving room
  useEffect(() => {
    if (!snapshot) setAutoPlay(false);
  }, [snapshot]);

  useAutoPlay({
    enabled: autoPlay,
    snapshot,
    actions: {
      sendAction,
      sendSevenChoice,
      sendSeotdaPick2,
      sendGostopPlay,
      sendGostopChooseFloor,
      sendGostopDecision,
      sendLiarsBid,
      sendLiarsChallenge,
      sendYachtRoll,
      sendYachtSelect,
      sendPresidentPlay,
      sendPresidentPass,
      sendLexioPlay,
      sendLexioPass,
      sendBlackjackBet,
      sendBlackjackAction,
      sendOneCardPlay,
      sendOneCardDraw,
      sendOneCardSuit,
      sendLiarWordChecked,
      sendLiarHint,
      sendLiarVote,
      sendLiarGuess,
      sendMarbleRoll,
      sendMarbleBuy,
      sendMarbleKeyOk,
      sendMarbleTravel,
      sendSkullKingBid,
      sendSkullKingPlay,
      sendCatchMindWord,
    },
  });

  // Unlock Web Audio API & mobile SpeechSynthesis on first user gesture
  useEffect(() => {
    const unlock = () => pokerSound.unlock();
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('touchend', unlock, { passive: true });
    window.addEventListener('click', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('touchend', unlock);
      window.removeEventListener('click', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  // Sync document.body.dataset.state ('title' | 'playing' | 'paused')
  useEffect(() => {
    if (!snapshot) {
      document.body.dataset.state = 'title';
    } else if (snapshot.paused) {
      document.body.dataset.state = 'paused';
    } else {
      document.body.dataset.state = 'playing';
    }
  }, [snapshot]);

  // Handle ?room=CODE and ?game=<id>&autostart=1
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const roomParam = params.get('room');
    const autostart = params.get('autostart');
    const gameParam = params.get('game');
    const validGames: GameType[] = [
      'holdem',
      'blackjack',
      'onecard',
      'seven_poker',
      'seotda_2',
      'seotda_3',
      'gostop',
      'liars_dice',
      'yacht_dice',
      'president',
      'lexio',
      'liar_game',
      'bluemarble',
      'skull_king',
      'catch_mind',
      'indian_poker',
    ];
    const normalizedGameParam =
      gameParam === 'skullKing'
        ? 'skull_king'
        : gameParam === 'catchMind'
          ? 'catch_mind'
          : gameParam === 'indianPoker'
            ? 'indian_poker'
            : gameParam;
    const targetGame: GameType = validGames.includes(normalizedGameParam as GameType)
      ? (normalizedGameParam as GameType)
      : 'holdem';

    if (roomParam) {
      const code = roomParam.trim().toUpperCase();
      setPendingRoomCode(code);
      if (getSavedNickname().trim()) {
        joinRoom(code, getSavedNickname().trim());
      } else {
        setJoinOpen(true);
      }
      return;
    }

    if (autostart === '1' && !autostartTriggeredRef.current) {
      autostartTriggeredRef.current = true;
      quickPractice(targetGame, getSavedNickname().trim() || '나 (Player)');
    }
  }, [joinRoom, quickPractice]);

  const handleToggleMuted = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      pokerSound.muted = next;
      if (next) {
        pokerSound.stopVoice();
        if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
          window.speechSynthesis.cancel();
        }
      }
      return next;
    });
  }, []);

  const handleToggleVoice = useCallback(() => {
    setVoiceEnabled((prev) => {
      const next = !prev;
      pokerSound.voiceEnabled = next;
      if (!next) {
        pokerSound.stopVoice();
        if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
          window.speechSynthesis.cancel();
        }
      }
      return next;
    });
  }, []);

  const handleQuickStartGame = useCallback(
    (gameType: GameType) => {
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
      pokerSound.unlock();
      quickPractice(gameType, nickname.trim() || '나 (Player)');
    },
    [nickname, quickPractice]
  );

  const handleOpenCreateForGame = useCallback((gameType: GameType) => {
    setSelectedCreateGame(gameType);
    setCreateOpen(true);
  }, []);

  const handleCreateSubmit = useCallback(
    (gameType: GameType, settings: CreateRoomPayload['settings'], initialBots: number) => {
      const cleanName = nickname.trim() || '호스트';
      setCreateOpen(false);
      createRoom(gameType, cleanName, settings, initialBots);
    },
    [nickname, createRoom]
  );

  const handleJoinSubmit = useCallback(
    (roomId: string) => {
      const cleanName = nickname.trim() || '플레이어';
      setJoinOpen(false);
      setPendingRoomCode(null);
      joinRoom(roomId, cleanName);
    },
    [nickname, joinRoom]
  );

  // Escape opens/closes settings modal in-game
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && snapshot) {
        if (rankingsOpen) setRankingsOpen(false);
        else setSettingsOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [snapshot, rankingsOpen]);

  return (
    <FxProvider>
      {errorMessage && (
        <div
          role="alert"
          data-error-banner="true"
          className="fixed top-3 sm:top-4 left-1/2 z-[70] -translate-x-1/2 w-[calc(100vw-24px)] sm:w-auto max-w-md flex items-start sm:items-center justify-between gap-2.5 rounded-xl border border-rose-400/55 bg-[#2E1015]/96 px-3.5 py-2.5 text-xs sm:text-sm font-semibold text-rose-100 shadow-2xl backdrop-blur-sm"
        >
          <span className="flex-1 break-words leading-snug">{errorMessage}</span>
          <button
            type="button"
            onClick={clearError}
            className="shrink-0 rounded p-1 text-rose-300 hover:bg-white/10 hover:text-white font-bold"
            aria-label="오류 닫기"
          >
            ✕
          </button>
        </div>
      )}

      {!connected && (reconnecting || Boolean(snapshot)) && (
        <div
          role="status"
          data-reconnect-banner="true"
          className={`fixed ${
            errorMessage ? 'top-16' : 'top-3 sm:top-4'
          } left-1/2 z-[65] -translate-x-1/2 w-[calc(100vw-24px)] sm:w-auto max-w-md flex items-center justify-between gap-2.5 rounded-xl border border-amber-400/55 bg-[#241A08]/96 px-3.5 py-2.5 text-xs sm:text-sm font-semibold text-amber-100 shadow-2xl backdrop-blur-sm`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-amber-400 animate-pulse" />
            <span className="leading-snug break-words">
              {snapshot ? '연결 끊김 · 자동 재접속 중...' : '서버 연결 끊김 · 재접속 중...'}
            </span>
          </div>
          <button
            type="button"
            onClick={reconnectNow}
            className="shrink-0 rounded-lg border border-amber-300/45 bg-amber-500/20 px-2.5 py-1 text-[11px] font-bold text-amber-100 hover:bg-amber-500/35 whitespace-nowrap"
          >
            다시 연결
          </button>
        </div>
      )}

      {holdem3dOpen && (!snapshot || snapshot.gameType === 'holdem') ? (
        <Holdem3DMode
          snapshot={snapshot && snapshot.gameType === 'holdem' ? (snapshot as HoldemSnapshot) : null}
          nickname={nickname}
          muted={muted}
          connected={connected}
          onKeepAlive={keepAlive}
          onToggleMuted={handleToggleMuted}
          onQuickPractice={() => handleQuickStartGame('holdem')}
          onCreateFriendRoom={() => {
            createRoom('holdem', nickname.trim() || '호스트', {
              roomName: '로열 미라지 · 테이블 3',
              maxSeats: 6,
              smallBlind: 50,
              bigBlind: 100,
              startingChips: 10000,
              turnTimeoutSec: 30,
            }, 0);
          }}
          onJoinRoom={(roomId) => handleJoinSubmit(roomId)}
          onAction={sendAction}
          onSitDown={sitDown}
          onRebuy={rebuy}
          onRevealCards={revealCards}
          onLeaveRoom={leaveRoom}
          onExitMode={() => {
            writeHoldem3DMode(false);
            setHoldem3dOpen(false);
          }}
        />
      ) : !snapshot ? (
        <GameSelectScreen
          nickname={nickname}
          onNicknameChange={setNickname}
          onQuickStartGame={handleQuickStartGame}
          onCreateGameRoom={handleOpenCreateForGame}
          onJoinRoom={handleJoinSubmit}
          onOpenJoin={() => setJoinOpen(true)}
          onOpenHoldem3D={() => {
            writeHoldem3DMode(true);
            setHoldem3dOpen(true);
          }}
          connected={connected}
          pendingRoomCode={pendingRoomCode}
        />
      ) : snapshot.gameType === 'holdem' ? (
        <PokerTable
          snapshot={snapshot}
          reactions={reactions}
          fourColor={fourColor}
          muted={muted}
          onToggleMuted={handleToggleMuted}
          onOpenRankings={() => setRankingsOpen(true)}
          onOpenSettings={() => setSettingsOpen(true)}
          onAction={sendAction}
          onSitDown={sitDown}
          onAddBot={addBot}
          onRemoveBot={removeBot}
          onStartGame={startGame}
          onNextHand={nextHand}
          onRebuy={rebuy}
          onRevealCards={revealCards}
          onSendChat={sendChat}
          onSendReaction={sendReaction}
          onLeaveRoom={leaveRoom}
          lastThrow={lastThrow}
          onThrowProp={sendThrowProp}
        />
      ) : snapshot.gameType === 'seven_poker' ? (
        <SevenPokerTable
          snapshot={snapshot}
          reactions={reactions}
          fourColor={fourColor}
          muted={muted}
          onToggleMuted={handleToggleMuted}
          onOpenRankings={() => setRankingsOpen(true)}
          onOpenSettings={() => setSettingsOpen(true)}
          onAction={sendAction}
          onChoiceSubmit={sendSevenChoice}
          onSitDown={sitDown}
          onAddBot={addBot}
          onRemoveBot={removeBot}
          onStartGame={startGame}
          onNextHand={nextHand}
          onRebuy={rebuy}
          onSendChat={sendChat}
          onSendReaction={sendReaction}
          onLeaveRoom={leaveRoom}
          lastThrow={lastThrow}
          onThrowProp={sendThrowProp}
        />
      ) : snapshot.gameType === 'seotda_2' || snapshot.gameType === 'seotda_3' ? (
        <SeotdaTable
          snapshot={snapshot}
          reactions={reactions}
          muted={muted}
          onToggleMuted={handleToggleMuted}
          onOpenRankings={() => setRankingsOpen(true)}
          onOpenSettings={() => setSettingsOpen(true)}
          onAction={sendAction}
          onPick2Submit={sendSeotdaPick2}
          onSitDown={sitDown}
          onAddBot={addBot}
          onRemoveBot={removeBot}
          onStartGame={startGame}
          onNextHand={nextHand}
          onRebuy={rebuy}
          onSendChat={sendChat}
          onSendReaction={sendReaction}
          onLeaveRoom={leaveRoom}
          lastThrow={lastThrow}
          onThrowProp={sendThrowProp}
        />
      ) : snapshot.gameType === 'gostop' ? (
        <GostopTable
          snapshot={snapshot}
          reactions={reactions}
          muted={muted}
          onToggleMuted={handleToggleMuted}
          onOpenRankings={() => setRankingsOpen(true)}
          onOpenSettings={() => setSettingsOpen(true)}
          onPlayCard={sendGostopPlay}
          onChooseFloor={sendGostopChooseFloor}
          onDecision={sendGostopDecision}
          onSitDown={sitDown}
          onAddBot={addBot}
          onRemoveBot={removeBot}
          onStartGame={startGame}
          onNextHand={nextHand}
          onRebuy={rebuy}
          onSendChat={sendChat}
          onSendReaction={sendReaction}
        />
      ) : snapshot.gameType === 'liars_dice' ? (
        <LiarsDiceTable
          snapshot={snapshot}
          reactions={reactions}
          muted={muted}
          onToggleMuted={handleToggleMuted}
          onOpenRankings={() => setRankingsOpen(true)}
          onOpenSettings={() => setSettingsOpen(true)}
          onPlaceBid={sendLiarsBid}
          onChallenge={sendLiarsChallenge}
          onSpotOn={sendLiarsSpotOn}
          onSitDown={sitDown}
          onAddBot={addBot}
          onRemoveBot={removeBot}
          onStartGame={startGame}
          onNextHand={nextHand}
          onRebuy={rebuy}
          onSendChat={sendChat}
          onSendReaction={sendReaction}
        />
      ) : snapshot.gameType === 'yacht_dice' ? (
        <YachtDiceTable
          snapshot={snapshot}
          reactions={reactions}
          muted={muted}
          onToggleMuted={handleToggleMuted}
          onOpenRankings={() => setRankingsOpen(true)}
          onOpenSettings={() => setSettingsOpen(true)}
          onToggleHold={sendYachtHold}
          onRoll={sendYachtRoll}
          onSelectCategory={sendYachtSelect}
          onSitDown={sitDown}
          onAddBot={addBot}
          onRemoveBot={removeBot}
          onStartGame={startGame}
          onNextHand={nextHand}
          onRebuy={rebuy}
          onSendChat={sendChat}
          onSendReaction={sendReaction}
        />
      ) : snapshot.gameType === 'president' ? (
        <PresidentTable
          snapshot={snapshot}
          reactions={reactions}
          fourColor={fourColor}
          muted={muted}
          onToggleMuted={handleToggleMuted}
          onOpenRankings={() => setRankingsOpen(true)}
          onOpenSettings={() => setSettingsOpen(true)}
          onPlayCards={sendPresidentPlay}
          onPass={sendPresidentPass}
          onSitDown={sitDown}
          onAddBot={addBot}
          onRemoveBot={removeBot}
          onStartGame={startGame}
          onNextHand={nextHand}
          onRebuy={rebuy}
          onSendChat={sendChat}
          onSendReaction={sendReaction}
        />
      ) : snapshot.gameType === 'lexio' ? (
        <LexioTable
          snapshot={snapshot}
          reactions={reactions}
          muted={muted}
          onToggleMuted={handleToggleMuted}
          onOpenRankings={() => setRankingsOpen(true)}
          onOpenSettings={() => setSettingsOpen(true)}
          onPlayTiles={sendLexioPlay}
          onPass={sendLexioPass}
          onSitDown={sitDown}
          onAddBot={addBot}
          onRemoveBot={removeBot}
          onStartGame={startGame}
          onNextHand={nextHand}
          onRebuy={rebuy}
          onSendChat={sendChat}
          onSendReaction={sendReaction}
        />
      ) : snapshot.gameType === 'blackjack' ? (
        <BlackjackTable
          snapshot={snapshot}
          reactions={reactions}
          fourColor={fourColor}
          muted={muted}
          onToggleMuted={handleToggleMuted}
          onOpenRankings={() => setRankingsOpen(true)}
          onOpenSettings={() => setSettingsOpen(true)}
          onConfirmBet={sendBlackjackBet}
          onAction={sendBlackjackAction}
          onSitDown={sitDown}
          onAddBot={addBot}
          onRemoveBot={removeBot}
          onStartGame={startGame}
          onNextHand={nextHand}
          onRebuy={rebuy}
          onSendChat={sendChat}
          onSendReaction={sendReaction}
          onLeaveRoom={leaveRoom}
          lastThrow={lastThrow}
          onThrowProp={sendThrowProp}
        />
      ) : snapshot.gameType === 'onecard' ? (
        <OneCardTable
          snapshot={snapshot}
          reactions={reactions}
          fourColor={fourColor}
          muted={muted}
          onToggleMuted={handleToggleMuted}
          onOpenRankings={() => setRankingsOpen(true)}
          onOpenSettings={() => setSettingsOpen(true)}
          onPlayCard={sendOneCardPlay}
          onDrawCard={sendOneCardDraw}
          onPickSuit={sendOneCardSuit}
          onCallOneCard={sendOneCardCall}
          onSitDown={sitDown}
          onAddBot={addBot}
          onRemoveBot={removeBot}
          onStartGame={startGame}
          onNextHand={nextHand}
          onRebuy={rebuy}
          onSendChat={sendChat}
          onSendReaction={sendReaction}
        />
      ) : snapshot.gameType === 'liar_game' ? (
        <LiarGameTable
          snapshot={snapshot}
          reactions={reactions}
          muted={muted}
          onToggleMuted={handleToggleMuted}
          onOpenRankings={() => setRankingsOpen(true)}
          onOpenSettings={() => setSettingsOpen(true)}
          onWordChecked={sendLiarWordChecked}
          onSubmitHint={sendLiarHint}
          onVote={sendLiarVote}
          onGuess={sendLiarGuess}
          onSitDown={sitDown}
          onAddBot={addBot}
          onRemoveBot={removeBot}
          onStartGame={startGame}
          onNextHand={nextHand}
          onRebuy={rebuy}
          onSendChat={sendChat}
          onSendReaction={sendReaction}
        />
      ) : snapshot.gameType === 'bluemarble' ? (
        <BlueMarbleTable
          snapshot={snapshot}
          reactions={reactions}
          muted={muted}
          onToggleMuted={handleToggleMuted}
          onOpenRankings={() => setRankingsOpen(true)}
          onOpenSettings={() => setSettingsOpen(true)}
          onRollDice={sendMarbleRoll}
          onBuyOrBuild={sendMarbleBuy}
          onAckGoldenKey={sendMarbleKeyOk}
          onWorldTravel={sendMarbleTravel}
          onSitDown={sitDown}
          onAddBot={addBot}
          onRemoveBot={removeBot}
          onStartGame={startGame}
          onNextHand={nextHand}
          onRebuy={rebuy}
          onSendChat={sendChat}
          onSendReaction={sendReaction}
        />
      ) : snapshot.gameType === 'skull_king' ? (
        <SkullKingTable
          snapshot={snapshot}
          reactions={reactions}
          muted={muted}
          onToggleMuted={handleToggleMuted}
          onOpenRankings={() => setRankingsOpen(true)}
          onOpenSettings={() => setSettingsOpen(true)}
          onSubmitBid={sendSkullKingBid}
          onPlayCard={sendSkullKingPlay}
          onSitDown={sitDown}
          onAddBot={addBot}
          onRemoveBot={removeBot}
          onStartGame={startGame}
          onNextHand={nextHand}
          onRebuy={rebuy}
          onSendChat={sendChat}
          onSendReaction={sendReaction}
        />
      ) : snapshot.gameType === 'catch_mind' ? (
        <div className="flex flex-col h-[100dvh] w-full overflow-hidden bg-gradient-to-b from-[#0f172a] via-[#111827] to-[#090d16]">
          <header className="shrink-0 flex items-center justify-between gap-2 px-3 py-1.5 border-b border-white/10 bg-slate-950/90 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={leaveRoom}
                className="rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 px-2.5 py-1 font-bold text-slate-200 shrink-0"
              >
                로비
              </button>
              <span className="font-bold text-pink-300 truncate">캐치마인드 · {snapshot.roomId}</span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setRankingsOpen(true)}
                className="rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 px-2.5 py-1 font-semibold text-slate-200"
              >
                규칙
              </button>
              <button
                type="button"
                onClick={handleToggleMuted}
                className="rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 px-2.5 py-1 font-semibold text-slate-200"
              >
                {muted ? '음소거' : '소리'}
              </button>
              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                className="rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 px-2.5 py-1 font-semibold text-slate-200"
              >
                설정
              </button>
            </div>
          </header>
          <div className="flex-1 min-h-0 overflow-hidden">
            <CatchMindTable
              snapshot={snapshot}
              onSelectWord={sendCatchMindWord}
              onSendDraw={sendCatchMindDraw}
              onSendGuess={sendCatchMindGuess}
              onSkipRound={sendCatchMindSkip}
              subscribeDraw={subscribeCatchMindDraw}
              onStartGame={startGame}
              onNextHand={nextHand}
              onAddBot={() => addBot()}
              onSitDown={sitDown}
              soundMuted={muted}
            />
          </div>
        </div>
      ) : snapshot.gameType === 'indian_poker' ? (
        <div className="flex flex-col h-[100dvh] w-full overflow-hidden bg-gradient-to-b from-[#062417] via-[#041b12] to-[#020f0a]">
          <header className="shrink-0 flex items-center justify-between gap-2 px-3 py-1.5 border-b border-white/10 bg-slate-950/90 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={leaveRoom}
                className="rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 px-2.5 py-1 font-bold text-slate-200 shrink-0"
              >
                로비
              </button>
              <span className="font-bold text-rose-300 truncate">인디언 포커 · {snapshot.roomId}</span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setRankingsOpen(true)}
                className="rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 px-2.5 py-1 font-semibold text-slate-200"
              >
                규칙
              </button>
              <button
                type="button"
                onClick={handleToggleMuted}
                className="rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 px-2.5 py-1 font-semibold text-slate-200"
              >
                {muted ? '음소거' : '소리'}
              </button>
              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                className="rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 px-2.5 py-1 font-semibold text-slate-200"
              >
                설정
              </button>
            </div>
          </header>
          <div className="flex-1 min-h-0 overflow-hidden">
            <IndianPokerTable
              snapshot={snapshot}
              onAction={sendAction}
              onStartGame={startGame}
              onNextHand={nextHand}
              onAddBot={() => addBot()}
              onSitDown={sitDown}
              soundMuted={muted}
            />
          </div>
        </div>
      ) : null}

      <CreateRoomModal
        open={createOpen}
        gameType={selectedCreateGame}
        onClose={() => setCreateOpen(false)}
        onSubmit={handleCreateSubmit}
      />

      <JoinRoomModal
        open={joinOpen}
        initialCode={pendingRoomCode ?? ''}
        onClose={() => setJoinOpen(false)}
        onSubmit={handleJoinSubmit}
      />

      {snapshot && (
        <>
          <HandRankingsModal
            open={rankingsOpen}
            gameType={snapshot.gameType}
            onClose={() => setRankingsOpen(false)}
            fourColor={fourColor}
          />
          <SettingsModal
            open={settingsOpen}
            onClose={() => setSettingsOpen(false)}
            roomId={snapshot.roomId}
            roomName={snapshot.gameType === 'holdem' ? snapshot.settings.roomName : snapshot.roomName}
            isHost={snapshot.hostId === snapshot.youPlayerId}
            paused={snapshot.paused}
            startingChips={snapshot.gameType === 'holdem' ? snapshot.settings.startingChips : snapshot.startingChips}
            seats={snapshot.seats
              .filter((s): s is NonNullable<typeof s> => Boolean(s))
              .map((s) => ({
                playerId: s.playerId,
                name: s.name,
                chips: s.chips,
                isBot: s.isBot,
              }))}
            onGrantChips={grantChips}
            showFourColor={
              snapshot.gameType === 'holdem' ||
              snapshot.gameType === 'seven_poker' ||
              snapshot.gameType === 'president' ||
              snapshot.gameType === 'blackjack' ||
              snapshot.gameType === 'onecard'
            }
            fourColor={fourColor}
            muted={muted}
            voiceEnabled={voiceEnabled}
            autoPlay={autoPlay}
            onToggleFourColor={() => setFourColor((v) => !v)}
            onToggleMuted={handleToggleMuted}
            onToggleVoice={handleToggleVoice}
            onToggleAutoPlay={() => setAutoPlay((v) => !v)}
            onTogglePause={togglePause}
            onLeaveRoom={() => {
              setSettingsOpen(false);
              setAutoPlay(false);
              leaveRoom();
            }}
          />
        </>
      )}

      {snapshot && snapshot.youSeatIndex >= 0 && autoPlay && (
        <button
          type="button"
          data-autoplay-active-pill="true"
          onClick={() => setAutoPlay(false)}
          className="fixed top-12 left-1/2 z-[45] -translate-x-1/2 inline-flex items-center gap-1.5 rounded-full border border-emerald-400/80 bg-[#082419]/95 px-3 py-1 text-[11px] font-bold text-emerald-200 shadow-lg hover:bg-emerald-900/90 whitespace-nowrap"
        >
          <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
          <span>자동 플레이 중 · 끄기</span>
        </button>
      )}
    </FxProvider>
  );
}
