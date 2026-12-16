import { useCallback, useEffect, useRef, useState } from 'react';
import { GameSelectScreen } from './components/GameSelectScreen';
import { GostopTable } from './components/GostopTable';
import { LexioTable } from './components/LexioTable';
import { LiarsDiceTable } from './components/LiarsDiceTable';
import { PokerTable } from './components/PokerTable';
import { PresidentTable } from './components/PresidentTable';
import {
  CreateRoomModal,
  HandRankingsModal,
  JoinRoomModal,
  SettingsModal,
} from './components/RoomModals';
import { SeotdaTable } from './components/SeotdaTable';
import { SevenPokerTable } from './components/SevenPokerTable';
import { YachtDiceTable } from './components/YachtDiceTable';
import type { GameType } from './games/registry';
import type { CreateRoomPayload } from './games/snapshotTypes';
import { getSavedNickname, usePokerSocket } from './hooks/usePokerSocket';
import { pokerSound } from './utils/sound';

export default function App() {
  const {
    connected,
    snapshot,
    errorMessage,
    clearError,
    reactions,
    createRoom,
    quickPractice,
    joinRoom,
    leaveRoom,
    sendAction,
    sendSevenChoice,
    sendSeotdaPick2,
    sendGostopPlay,
    sendGostopChooseFloor,
    sendGostopDecision,
    sendLiarsBid,
    sendLiarsChallenge,
    sendYachtHold,
    sendYachtRoll,
    sendYachtSelect,
    sendPresidentPlay,
    sendPresidentPass,
    sendLexioPlay,
    sendLexioPass,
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
  const [pendingRoomCode, setPendingRoomCode] = useState<string | null>(null);
  const autostartTriggeredRef = useRef(false);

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
      'seven_poker',
      'seotda_2',
      'seotda_3',
      'gostop',
      'liars_dice',
      'yacht_dice',
      'president',
      'lexio',
    ];
    const targetGame: GameType = validGames.includes(gameParam as GameType)
      ? (gameParam as GameType)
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
      if (next && typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      return next;
    });
  }, []);

  const handleToggleVoice = useCallback(() => {
    setVoiceEnabled((prev) => {
      const next = !prev;
      pokerSound.voiceEnabled = next;
      if (!next && typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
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
    <>
      {errorMessage && (
        <div
          role="alert"
          className="fixed top-4 left-1/2 z-[60] -translate-x-1/2 flex items-center gap-3 rounded-lg border border-rose-500/40 bg-[#2A1014] px-4 py-2.5 text-xs sm:text-sm font-medium text-rose-100 shadow-2xl"
        >
          <span>{errorMessage}</span>
          <button
            type="button"
            onClick={clearError}
            className="text-rose-300 hover:text-white font-bold"
            aria-label="오류 닫기"
          >
            ✕
          </button>
        </div>
      )}

      {!snapshot ? (
        <GameSelectScreen
          nickname={nickname}
          onNicknameChange={setNickname}
          onQuickStartGame={handleQuickStartGame}
          onCreateGameRoom={handleOpenCreateForGame}
          onOpenJoin={() => setJoinOpen(true)}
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
              snapshot.gameType === 'president'
            }
            fourColor={fourColor}
            muted={muted}
            voiceEnabled={voiceEnabled}
            onToggleFourColor={() => setFourColor((v) => !v)}
            onToggleMuted={handleToggleMuted}
            onToggleVoice={handleToggleVoice}
            onTogglePause={togglePause}
            onLeaveRoom={() => {
              setSettingsOpen(false);
              leaveRoom();
            }}
          />
        </>
      )}
    </>
  );
}
